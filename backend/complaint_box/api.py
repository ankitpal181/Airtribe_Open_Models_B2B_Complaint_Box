from collections.abc import Callable
from contextlib import asynccontextmanager
from datetime import datetime
import os
from pathlib import Path
from sqlite3 import Row
import time
from typing import Annotated, Literal

from anyio import create_task_group, to_thread
from dotenv import dotenv_values
from fastapi import FastAPI, HTTPException, Path as ApiPath, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .callbacks import CallAdapter, Outcome, dispatch_callbacks, mock_call
from .sarvam import SarvamClient, SarvamSettings, SarvamWebhook
from .store import Store


CALL_DELAY_SECONDS = 30
CALLBACK_MESSAGE = 'You’ll receive a call in 30 seconds.'
DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / 'complaints.sqlite3'
DEFAULT_ENV_PATH = DEFAULT_DB_PATH.with_name('.env')
ComplaintId = Annotated[int, ApiPath(ge=1, le=2**63 - 1)]


class Order(BaseModel):
    id: str
    retailer: str
    product: str


class Complaint(BaseModel):
    id: int
    order_id: str
    status: Literal['scheduled', 'calling', 'completed', 'failed']
    created_at: datetime
    scheduled_call_at: datetime
    call_started_at: datetime | None
    call_finished_at: datetime | None
    transcript: str | None
    agent_message: str | None
    outcome: Outcome | None
    support_callback_required: bool
    error: str | None
    sarvam_attempt_id: str | None = None
    sarvam_interaction_id: str | None = None


class ComplaintSubmission(Complaint):
    message: str | None


def complaint_fields(row: Row):
    return {**dict(row), 'support_callback_required': row['outcome'] == 'escalated'}


def create_app(db_path: Path | None = None, *, call_adapter: CallAdapter = mock_call,
               clock: Callable[[], float] = time.time, poll_interval: float = 0.25,
               sarvam: SarvamClient | None = None, env_file: Path | None = None) -> FastAPI:
    file_values = dotenv_values(env_file) if env_file is not None else {}
    environment = {key: value for key, value in file_values.items() if value is not None} | dict(os.environ)
    store = Store(db_path if db_path is not None else Path(environment.get('COMPLAINT_DB_PATH', DEFAULT_DB_PATH)))

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        provider = environment.get('COMPLAINT_CALL_PROVIDER', 'mock').strip().lower()
        if provider not in {'mock', 'sarvam'}:
            raise ValueError('COMPLAINT_CALL_PROVIDER must be mock or sarvam')
        mock_mode = environment.get('SARVAM_MOCK_MODE', 'false').strip().lower()
        if mock_mode not in {'true', 'false'}:
            raise ValueError('SARVAM_MOCK_MODE must be true or false')
        active_sarvam = None if mock_mode == 'true' else sarvam
        if mock_mode == 'false' and active_sarvam is None and provider == 'sarvam':
            active_sarvam = SarvamClient(SarvamSettings.from_environment(environment))
        await to_thread.run_sync(store.initialize)
        async with create_task_group() as tasks:
            tasks.start_soon(dispatch_callbacks, store, call_adapter, clock, poll_interval, active_sarvam)
            try:
                yield
            finally:
                tasks.cancel_scope.cancel()

    app = FastAPI(title='Fragrances Complaint Box', lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=['http://localhost:5173', 'http://127.0.0.1:5173'],
        allow_methods=['GET', 'POST'],
        allow_headers=['Content-Type'],
    )

    @app.get('/orders')
    def list_orders() -> list[Order]:
        return [Order.model_validate(dict(row)) for row in store.list_orders()]

    @app.post('/orders/{order_id}/complaints', status_code=201,
              responses={200: {'model': ComplaintSubmission, 'description': 'Existing complaint'}})
    def raise_complaint(order_id: str, response: Response) -> ComplaintSubmission:
        now = clock()
        row, created = store.create_complaint(order_id, now, now + CALL_DELAY_SECONDS)
        if row is None:
            raise HTTPException(404, 'Order not found')
        if not created:
            response.status_code = 200
        return ComplaintSubmission(**complaint_fields(row), message=CALLBACK_MESSAGE if created else None)

    @app.get('/complaints')
    def list_complaints() -> list[Complaint]:
        return [Complaint.model_validate(complaint_fields(row)) for row in store.list_complaints()]

    @app.get('/complaints/{complaint_id}')
    def get_complaint(complaint_id: ComplaintId) -> Complaint:
        row = store.get_complaint(complaint_id)
        if row is None:
            raise HTTPException(404, 'Complaint not found')
        return Complaint.model_validate(complaint_fields(row))

    @app.post('/webhooks/sarvam', status_code=204)
    def receive_sarvam_webhook(event: SarvamWebhook) -> Response:
        received = store.finish_sarvam_call(event.webhook_config.metadata.callback_token,
                                            event.attempt_id, event.interaction_id, event.result(), clock())
        if not received:
            raise HTTPException(404, 'Sarvam call attempt not found')
        return Response(status_code=204)

    return app


app = create_app(env_file=DEFAULT_ENV_PATH)
