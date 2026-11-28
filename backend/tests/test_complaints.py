import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from threading import Barrier, Event
import time

import pytest
from fastapi.testclient import TestClient

from complaint_box.api import create_app


class Clock:
    now = 1_796_000_000.0

    def __call__(self):
        return self.now


@pytest.fixture
def clock():
    return Clock()


@pytest.fixture
def app_factory(tmp_path, clock):
    def make_app(**kwargs):
        return create_app(tmp_path / 'complaints.sqlite3', clock=clock,
                          poll_interval=0.01, **kwargs)

    return make_app


def wait_for_status(client, complaint_id, status):
    deadline = time.monotonic() + 3
    while time.monotonic() < deadline:
        complaint = client.get(f'/complaints/{complaint_id}').json()
        if complaint['status'] == status:
            return complaint
        time.sleep(0.01)
    pytest.fail(f'Complaint {complaint_id} did not reach {status}')


def test_create_and_dispatch_both_seeded_orders(app_factory, clock):
    with TestClient(app_factory()) as client:
        orders = client.get('/orders')
        assert orders.status_code == 200
        assert {order['id'] for order in orders.json()} == {'FR-1001', 'FR-1002'}

        first = client.post('/orders/FR-1001/complaints')
        assert first.status_code == 201
        replacement = first.json()
        assert replacement['status'] == 'scheduled'
        assert replacement['message'] == 'You’ll receive a call in 30 seconds.'
        assert replacement['transcript'] is None
        due = datetime.fromisoformat(replacement['scheduled_call_at'])
        created = datetime.fromisoformat(replacement['created_at'])
        assert (due - created).total_seconds() == 30

        clock.now += 1
        second = client.post('/orders/FR-1002/complaints')
        assert second.status_code == 201
        escalation = second.json()

        clock.now += 28
        time.sleep(0.08)
        assert client.get(f"/complaints/{replacement['id']}").json()['status'] == 'scheduled'

        clock.now += 1
        replacement = wait_for_status(client, replacement['id'], 'completed')
        assert datetime.fromisoformat(replacement['call_started_at']) == due
        assert replacement['outcome'] == 'replacement'
        assert replacement['support_callback_required'] is False
        assert 'replacement' in replacement['agent_message'].lower()
        assert replacement['agent_message'] in replacement['transcript']
        assert 'Retailer:' in replacement['transcript']
        assert client.get(f"/complaints/{escalation['id']}").json()['status'] == 'scheduled'

        clock.now += 1
        escalation = wait_for_status(client, escalation['id'], 'completed')
        assert escalation['outcome'] == 'escalated'
        assert escalation['support_callback_required'] is True
        assert 'support team will call you back' in escalation['agent_message']
        assert escalation['agent_message'] in escalation['transcript']
        assert client.get('/complaints').json() == [escalation, replacement]

        duplicate = client.post('/orders/FR-1001/complaints')
        assert duplicate.status_code == 200
        assert duplicate.json()['id'] == replacement['id']
        assert duplicate.json()['status'] == 'completed'
        assert duplicate.json()['message'] is None


def test_unknown_order_and_complaint_return_404(app_factory):
    with TestClient(app_factory()) as client:
        assert client.post('/orders/missing/complaints').status_code == 404
        assert client.get('/complaints/999').status_code == 404
        assert client.get('/complaints').json() == []


@pytest.mark.parametrize('origin', ['http://localhost:5173', 'http://127.0.0.1:5173'])
def test_vite_origin_can_load_orders_and_submit_complaints(app_factory, origin):
    with TestClient(app_factory()) as client:
        for method, path in [('GET', '/orders'), ('POST', '/orders/FR-1001/complaints')]:
            preflight = client.options(path, headers={
                'Origin': origin,
                'Access-Control-Request-Method': method,
                'Access-Control-Request-Headers': 'content-type',
            })
            assert preflight.status_code == 200
            assert preflight.headers['access-control-allow-origin'] == origin

        orders = client.get('/orders', headers={'Origin': origin})
        assert orders.headers['access-control-allow-origin'] == origin
        complaint = client.post('/orders/FR-1001/complaints', headers={'Origin': origin},
                                json={'type': 'damaged', 'description': 'Two bottles broke.'})
        assert complaint.status_code == 201
        assert complaint.headers['access-control-allow-origin'] == origin

        unlisted = client.get('/orders', headers={'Origin': 'https://unlisted.example'})
        assert 'access-control-allow-origin' not in unlisted.headers


def test_simultaneous_requests_create_one_complaint(app_factory):
    barrier = Barrier(6)

    with TestClient(app_factory()) as client:
        def submit(_):
            barrier.wait(timeout=5)
            return client.post('/orders/FR-1001/complaints')

        with ThreadPoolExecutor(max_workers=6) as pool:
            responses = list(pool.map(submit, range(6)))

        assert sorted(response.status_code for response in responses) == [200] * 5 + [201]
        assert len({response.json()['id'] for response in responses}) == 1
        assert len(client.get('/complaints').json()) == 1


def test_scheduled_complaint_survives_restart(app_factory, clock):
    with TestClient(app_factory()) as client:
        complaint = client.post('/orders/FR-1001/complaints').json()

    clock.now += 31
    with TestClient(app_factory()) as client:
        result = wait_for_status(client, complaint['id'], 'completed')
        assert result['scheduled_call_at'] == complaint['scheduled_call_at']
        assert result['outcome'] == 'replacement'


def test_interrupted_call_is_requeued_on_restart(app_factory, clock):
    started = Event()

    async def interrupted_call(order_id, phone_number):
        assert (order_id, phone_number) == ('FR-1002', '+12025550102')
        started.set()
        await asyncio.Event().wait()

    with TestClient(app_factory(call_adapter=interrupted_call)) as client:
        complaint = client.post('/orders/FR-1002/complaints').json()
        clock.now += 30
        assert started.wait(timeout=3)
        assert client.get(f"/complaints/{complaint['id']}").json()['status'] == 'calling'

    with TestClient(app_factory()) as client:
        result = wait_for_status(client, complaint['id'], 'completed')
        assert result['outcome'] == 'escalated'


def test_adapter_failure_is_visible_to_support(app_factory, clock):
    async def failed_call(order_id, phone_number):
        raise RuntimeError('Example adapter error')

    with TestClient(app_factory(call_adapter=failed_call)) as client:
        complaint = client.post('/orders/FR-1001/complaints').json()
        clock.now += 30
        result = wait_for_status(client, complaint['id'], 'failed')
        assert result['error'] == 'Mock callback failed.'
        assert result['call_finished_at'] is not None
        assert result['transcript'] is None
        assert result['agent_message'] is None
        assert result['outcome'] is None
        assert result['support_callback_required'] is False
