from dataclasses import replace
import json
import time

import httpx
import pytest
from fastapi.testclient import TestClient

from complaint_box import api
from complaint_box.api import create_app
from complaint_box.sarvam import SarvamClient, SarvamSettings


@pytest.mark.parametrize('mock_mode', ['true', 'false'])
def test_backend_reads_dotenv_and_prefers_process_environment(tmp_path, monkeypatch, mock_mode):
    values = {
        'COMPLAINT_CALL_PROVIDER': 'sarvam',
        'SARVAM_MOCK_MODE': mock_mode,
        'SARVAM_API_KEY': 'file-test-key',
        'SARVAM_ORG_ID': 'test-org',
        'SARVAM_WORKSPACE_ID': 'test-workspace',
        'SARVAM_AGENT_ID': 'test-agent',
        'SARVAM_AGENT_VERSION': '4',
        'SARVAM_CONNECTION_ID': 'test-connection',
        'SARVAM_PHONE_NUMBER': '+12025550100',
        'SARVAM_WEBHOOK_URL': 'https://callbacks.example.net/webhooks/sarvam',
    }
    for name in values:
        monkeypatch.delenv(name, raising=False)
    monkeypatch.delenv('SARVAM_TEST_RECIPIENT', raising=False)
    monkeypatch.setenv('SARVAM_AGENT_VERSION', '5')
    env_file = tmp_path / '.env'
    env_file.write_text('\n'.join(f'{name}={value}' for name, value in values.items()), encoding='utf-8')
    loaded = []

    def make_sarvam(settings):
        loaded.append(settings)
        return SarvamClient(settings, transport=httpx.MockTransport(lambda _: pytest.fail('Unexpected call')))

    monkeypatch.setattr(api, 'SarvamClient', make_sarvam)
    with TestClient(create_app(tmp_path / 'complaints.sqlite3', env_file=env_file)) as client:
        assert client.get('/orders').status_code == 200
    if mock_mode == 'true':
        assert loaded == []
        return
    assert len(loaded) == 1
    assert loaded[0].api_key == 'file-test-key'
    assert loaded[0].agent_version == 5
    assert loaded[0].webhook_url == values['SARVAM_WEBHOOK_URL']


@pytest.fixture
def integration(tmp_path):
    now = [1_796_000_000.0]
    requests = []

    def provider(request):
        requests.append((request, json.loads(request.content)))
        return httpx.Response(200, json={'attempt_id': 'sarvam-attempt-1'})

    settings = SarvamSettings(
        api_key='test-key', org_id='test-org', workspace_id='test-workspace',
        agent_id='test-agent', agent_version=4, connection_id='test-connection',
        phone_number='+12025550100', webhook_url='https://callbacks.example.net/webhooks/sarvam',
        test_recipient='+12025550199',
    )
    sarvam = SarvamClient(settings, transport=httpx.MockTransport(provider))

    def make_app(provider=sarvam):
        return create_app(tmp_path / 'complaints.sqlite3', sarvam=provider,
                          clock=lambda: now[0], poll_interval=0.01)

    return make_app, now, requests, sarvam


def wait_for_attempt(client, complaint_id):
    deadline = time.monotonic() + 3
    while time.monotonic() < deadline:
        complaint = client.get(f'/complaints/{complaint_id}').json()
        if complaint['sarvam_attempt_id']:
            return complaint
        time.sleep(0.01)
    pytest.fail('The mocked provider did not receive a call request')


@pytest.mark.parametrize(('status', 'agent_outcome', 'outcome', 'follow_up'), [
    ('connected', 'replacement', 'replacement', False),
    ('connected', 'escalated', 'escalated', True),
    ('connected', None, 'escalated', True),
    ('no_answer', None, None, False),
])
def test_sarvam_callback_survives_restart_and_saves_webhook(
    integration, status, agent_outcome, outcome, follow_up,
):
    make_app, now, requests, _ = integration
    with TestClient(make_app()) as client:
        response = client.post('/orders/FR-1001/complaints')
        assert response.status_code == 201
        complaint_id = response.json()['id']
        assert response.json()['message'] == 'You’ll receive a call in 30 seconds.'
        now[0] += 29
        time.sleep(0.05)
        assert requests == []
        now[0] += 1
        assert wait_for_attempt(client, complaint_id)['status'] == 'calling'

    request, sent = requests[0]
    assert request.url == 'https://apps.sarvam.ai/api/outbounds/v1/orgs/test-org/workspaces/test-workspace/outbounds'
    assert request.headers['X-API-Key'] == 'test-key'
    assert sent['app_config'] == {
        'app_id': 'test-agent', 'app_version': 4,
        'connection_config': {'connection_id': 'test-connection', 'agent_phone_number': '+12025550100'},
    }
    assert sent['user_config'] == {'user_phone_number': '+12025550199'}
    assert sent['webhook_config']['url'] == 'https://callbacks.example.net/webhooks/sarvam'
    connected = status == 'connected'
    webhook = {
        'attempt_id': 'sarvam-attempt-1', 'status': status,
        'webhook_config': sent['webhook_config'],
        'interaction_id': 'interaction-1' if connected else None,
        'final_agent_variables': {'outcome': agent_outcome} if connected else None,
        'interaction_transcript': [
            {'role': 'user', 'en_text': 'My order arrived damaged.'},
            {'role': 'agent', 'en_text': 'I can help with this order.'},
        ] if connected else None,
    }

    with TestClient(make_app()) as client:
        assert client.get(f'/complaints/{complaint_id}').json()['status'] == 'calling'
        assert client.post('/webhooks/sarvam', json={**webhook, 'webhook_config': {
            'metadata': {'callback_token': 'wrong-token'},
        }}).status_code == 404
        assert client.post('/webhooks/sarvam', json={**webhook, 'attempt_id': 'other-attempt'}).status_code == 404
        assert client.post('/webhooks/sarvam', json=webhook).status_code == 204
        complaint = client.get('/complaints').json()[0]
        assert complaint['status'] == ('completed' if connected else 'failed')
        assert complaint['outcome'] == outcome
        assert complaint['support_callback_required'] is follow_up
        assert 'sarvam_token' not in complaint
        if connected:
            assert complaint['sarvam_interaction_id'] == 'interaction-1'
            assert complaint['transcript'] == 'Retailer: My order arrived damaged.\nAgent: I can help with this order.'
            assert complaint['agent_message'] == 'I can help with this order.'
        else:
            assert complaint['error'] == 'Sarvam callback: no answer.'
            assert complaint['transcript'] is None
        now[0] += 1
        assert client.post('/webhooks/sarvam', json=webhook).status_code == 204
        assert client.get('/complaints').json()[0] == complaint
        assert len(requests) == 1


def test_seeded_demo_phone_is_never_sent_without_a_test_recipient(integration):
    make_app, now, requests, sarvam = integration
    provider = SarvamClient(replace(sarvam.settings, test_recipient=None), transport=sarvam.transport)
    with TestClient(make_app(provider)) as client:
        complaint = client.post('/orders/FR-1001/complaints').json()
        now[0] += 30
        deadline = time.monotonic() + 3
        while time.monotonic() < deadline:
            complaint = client.get(f"/complaints/{complaint['id']}").json()
            if complaint['status'] == 'failed':
                break
            time.sleep(0.01)
        assert complaint['status'] == 'failed'
        assert 'demo phone number' in complaint['error']
        assert requests == []


def test_webhook_can_arrive_before_the_outbound_response(integration):
    make_app, now, _, sarvam = integration

    async def provider(request):
        sent = json.loads(request.content)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            response = await client.post('/webhooks/sarvam', json={
                'attempt_id': 'early-attempt', 'status': 'connected',
                'webhook_config': sent['webhook_config'],
                'final_agent_variables': {'outcome': 'replacement', 'agent_message': 'I will send a replacement.'},
            })
            assert response.status_code == 204
        return httpx.Response(200, json={'attempt_id': 'early-attempt'})

    app = make_app(SarvamClient(sarvam.settings, transport=httpx.MockTransport(provider)))
    with TestClient(app) as client:
        complaint = client.post('/orders/FR-1001/complaints').json()
        now[0] += 30
        finished = wait_for_attempt(client, complaint['id'])
        assert finished['status'] == 'completed'
        assert finished['sarvam_attempt_id'] == 'early-attempt'
        assert finished['agent_message'] == 'I will send a replacement.'
