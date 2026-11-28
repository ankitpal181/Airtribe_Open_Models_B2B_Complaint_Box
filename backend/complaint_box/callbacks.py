from collections.abc import Awaitable, Callable
from dataclasses import dataclass
import logging
from secrets import token_urlsafe
from typing import Literal

from anyio import sleep, to_thread

from .sarvam import SarvamClient, SarvamDispatchError
from .store import Store


logger = logging.getLogger(__name__)
Outcome = Literal['replacement', 'escalated']


@dataclass(frozen=True)
class CallResult:
    transcript: str
    agent_message: str
    outcome: Outcome


CallAdapter = Callable[[str, str], Awaitable[CallResult]]


async def mock_call(order_id: str, phone_number: str) -> CallResult:
    if order_id == 'FR-1001':
        issue = 'Two bottles arrived damaged.'
        message = 'We will arrange a replacement for the damaged bottles.'
        outcome = 'replacement'
    else:
        issue = 'The shipment is marked delivered, but we never received it.'
        message = 'I’ve escalated this to the wholesaler. Our support team will call you back.'
        outcome = 'escalated'

    transcript = f'Agent: How can I help with order {order_id}?\nRetailer: {issue}\nAgent: {message}'
    return CallResult(transcript, message, outcome)


async def dispatch_callbacks(store: Store, call_adapter: CallAdapter,
                             clock: Callable[[], float], poll_interval: float,
                             sarvam: SarvamClient | None):
    while True:
        token = token_urlsafe(32) if sarvam is not None else None
        complaint = await to_thread.run_sync(store.claim_due, clock(), token)
        if complaint is None:
            await sleep(poll_interval)
            continue

        complaint_id = complaint['id']
        if sarvam is not None and token is not None:
            try:
                attempt_id = await sarvam.start_call(complaint['phone_number'], token)
            except SarvamDispatchError as exc:
                await to_thread.run_sync(store.fail_call, complaint_id, clock(), str(exc))
            else:
                await to_thread.run_sync(store.record_sarvam_attempt, complaint_id, attempt_id)
            continue

        try:
            result = await call_adapter(complaint['order_id'], complaint['phone_number'])
        except Exception:
            logger.exception('Mock callback failed for complaint %s', complaint_id)
            await to_thread.run_sync(store.fail_call, complaint_id, clock(), 'Mock callback failed.')
        else:
            await to_thread.run_sync(store.complete_call, complaint_id, clock(),
                                     result.transcript, result.agent_message, result.outcome)
