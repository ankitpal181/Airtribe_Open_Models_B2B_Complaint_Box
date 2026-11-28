from collections.abc import Mapping
from dataclasses import dataclass, field
import re
from typing import Literal
from urllib.parse import quote, urlsplit

import httpx
from pydantic import BaseModel, Field


PHONE_PATTERN = re.compile(r'\+[1-9][0-9]{6,14}\Z')


@dataclass(frozen=True)
class SarvamSettings:
    api_key: str = field(repr=False)
    org_id: str
    workspace_id: str
    agent_id: str
    agent_version: int
    connection_id: str
    phone_number: str
    webhook_url: str
    test_recipient: str | None = None

    @classmethod
    def from_environment(cls, environment: Mapping[str, str]):
        names = ('api_key', 'org_id', 'workspace_id', 'agent_id', 'agent_version',
                 'connection_id', 'phone_number', 'webhook_url')
        values = {name: environment.get(f'SARVAM_{name.upper()}', '').strip() for name in names}
        missing = [f'SARVAM_{name.upper()}' for name, value in values.items() if not value]
        if missing:
            raise ValueError(f'Missing Sarvam settings: {", ".join(missing)}')

        version = values.pop('agent_version')
        if not re.fullmatch(r'[1-9][0-9]*', version):
            raise ValueError('SARVAM_AGENT_VERSION must be a positive integer')
        webhook = urlsplit(values['webhook_url'])
        if (webhook.scheme != 'https' or not webhook.hostname or webhook.username
                or webhook.password or webhook.fragment or webhook.hostname == 'localhost'
                or webhook.hostname.endswith('.yourdomain.com') or webhook.hostname == 'yourdomain.com'):
            raise ValueError('SARVAM_WEBHOOK_URL must be a reachable HTTPS callback URL')
        recipient = environment.get('SARVAM_TEST_RECIPIENT', '').strip() or None
        if not PHONE_PATTERN.fullmatch(values['phone_number']) or (
            recipient is not None and not PHONE_PATTERN.fullmatch(recipient)
        ):
            raise ValueError('Sarvam phone numbers must be in E.164 format')
        return cls(**values, agent_version=int(version), test_recipient=recipient)


class SarvamDispatchError(Exception):
    """A call submission error safe to show on the complaint dashboard."""


class SarvamClient:
    def __init__(self, settings: SarvamSettings, *, transport: httpx.AsyncBaseTransport | None = None):
        self.settings = settings
        self.transport = transport

    async def start_call(self, phone_number: str, callback_token: str) -> str:
        settings = self.settings
        recipient = settings.test_recipient or phone_number
        if not settings.test_recipient and re.fullmatch(r'\+1[0-9]{3}55501[0-9]{2}', recipient):
            raise SarvamDispatchError('The order has a demo phone number. Set an authorized test recipient.')
        if not PHONE_PATTERN.fullmatch(recipient):
            raise SarvamDispatchError('The retailer callback number is invalid.')

        org_id = quote(settings.org_id, safe='')
        workspace_id = quote(settings.workspace_id, safe='')
        url = f'https://apps.sarvam.ai/api/outbounds/v1/orgs/{org_id}/workspaces/{workspace_id}/outbounds'
        payload = {
            'app_config': {
                'app_id': settings.agent_id,
                'app_version': settings.agent_version,
                'connection_config': {
                    'connection_id': settings.connection_id,
                    'agent_phone_number': settings.phone_number,
                },
            },
            'user_config': {'user_phone_number': recipient},
            'webhook_config': {
                'url': settings.webhook_url,
                'metadata': {'callback_token': callback_token},
            },
        }
        try:
            async with httpx.AsyncClient(timeout=15, transport=self.transport) as client:
                response = await client.post(url, json=payload, headers={'X-API-Key': settings.api_key})
                response.raise_for_status()
                data = response.json()
        except httpx.HTTPStatusError as exc:
            raise SarvamDispatchError(f'Sarvam rejected the submission (HTTP {exc.response.status_code}).') from exc
        except (httpx.RequestError, ValueError) as exc:
            raise SarvamDispatchError('Sarvam did not confirm the call submission.') from exc
        attempt_id = data.get('attempt_id') if isinstance(data, dict) else None
        if not isinstance(attempt_id, str) or not attempt_id.strip():
            raise SarvamDispatchError('Sarvam did not return a call attempt ID.')
        return attempt_id


class WebhookMetadata(BaseModel):
    callback_token: str = Field(min_length=1, max_length=128)


class WebhookConfig(BaseModel):
    metadata: WebhookMetadata


class TranscriptTurn(BaseModel):
    role: Literal['agent', 'user']
    en_text: str


@dataclass(frozen=True)
class SarvamResult:
    status: Literal['completed', 'failed']
    transcript: str | None = None
    agent_message: str | None = None
    outcome: str | None = None
    error: str | None = None


class SarvamWebhook(BaseModel):
    attempt_id: str = Field(min_length=1)
    status: Literal['connected', 'no_answer', 'busy', 'failed']
    webhook_config: WebhookConfig
    interaction_id: str | None = None
    final_agent_variables: dict[str, object] | None = None
    interaction_transcript: list[TranscriptTurn] | None = None

    def result(self) -> SarvamResult:
        if self.status != 'connected':
            return SarvamResult('failed', error=f"Sarvam callback: {self.status.replace('_', ' ')}.")

        turns = self.interaction_transcript or []
        transcript = '\n'.join(
            f"{'Agent' if turn.role == 'agent' else 'Retailer'}: {turn.en_text}" for turn in turns
        )
        variables = self.final_agent_variables or {}
        outcome = variables.get('outcome')
        replacement = isinstance(outcome, str) and outcome.strip().lower() in {'replace', 'replacement'}
        agent_message = variables.get('agent_message')
        if not isinstance(agent_message, str) or not agent_message.strip():
            agent_message = '\n'.join(turn.en_text for turn in turns if turn.role == 'agent')
        return SarvamResult('completed', transcript or None, agent_message or None,
                            'replacement' if replacement else 'escalated')
