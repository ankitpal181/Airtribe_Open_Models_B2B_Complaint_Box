# Fragrances Complaint Box

A FastAPI backend for order complaints from fragrance retailers. It creates one complaint per order, starts a callback after 30 seconds, and stores the result in SQLite for the wholesaler’s dashboard. Local runs default to mock calls.

## Run locally

Install Python 3.12, then open a terminal in the `backend` folder. Create a virtual environment, install the dependencies, and start the server using the commands for your system.

### macOS and Linux

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn complaint_box.api:app --host 127.0.0.1 --port 8000 --workers 1
```

### Windows PowerShell

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn complaint_box.api:app --host 127.0.0.1 --port 8000 --workers 1
```

If `py` is unavailable on Windows, use `python -m venv .venv` with Python 3.12 on your `PATH`. On macOS or Linux, use `python3.12` if `python3` points to a different version.

The server creates `complaints.sqlite3` in the `backend` folder on first startup. Set `COMPLAINT_DB_PATH` before startup to use another file in an existing directory. Use one server process per database so startup can safely requeue any interrupted mock call.

## Try the API

Open the interactive [API docs](http://127.0.0.1:8000/docs) or run these commands in a second terminal. In Windows PowerShell, use `curl.exe` in place of `curl`.

```sh
curl http://127.0.0.1:8000/orders
curl -X POST http://127.0.0.1:8000/orders/FR-1001/complaints
curl -X POST http://127.0.0.1:8000/orders/FR-1002/complaints
```

Wait about 30 seconds after submitting, then run `curl http://127.0.0.1:8000/complaints` to see both outcomes. To fetch one complaint, use its `id` from the submission response in `GET /complaints/{complaint_id}`.

| Endpoint | Behavior |
| --- | --- |
| `GET /orders` | Lists the seeded orders. The worker looks up phone numbers internally. |
| `POST /orders/{order_id}/complaints` | Returns `201` with the scheduled time and “You’ll receive a call in 30 seconds.” A repeat returns `200` with the existing complaint and `message` set to `null`. An unknown order returns `404`. |
| `GET /complaints` | Lists complaints newest first. |
| `GET /complaints/{complaint_id}` | Returns a complaint by ID. An unknown complaint returns `404`. |

`FR-1001` completes with `outcome: replacement`. `FR-1002` completes with `outcome: escalated` and `support_callback_required: true`. Completed records include `transcript` and `agent_message`. Failed mock calls appear with `status: failed` and an error message. Timestamps are returned in UTC.

## Enable Sarvam callbacks

Copy `backend/.env.example` to `backend/.env`, then fill in your Sarvam settings. From the `backend` folder, use `cp .env.example .env` on macOS or Linux, or `Copy-Item .env.example .env` in PowerShell. Git ignores `backend/.env`.

FastAPI reads this file on startup. Variables set in the backend process environment take precedence. To enable real calls once the credentials and webhook are ready, set `COMPLAINT_CALL_PROVIDER=sarvam` and leave `SARVAM_MOCK_MODE=false`. Restart FastAPI to apply changes.

| Variable | Value |
| --- | --- |
| `COMPLAINT_CALL_PROVIDER` | `sarvam` for provider calls, or `mock` for local development. |
| `SARVAM_MOCK_MODE` | Optional. `true` forces the local mock callback. `false` honors `COMPLAINT_CALL_PROVIDER`. |
| `SARVAM_API_KEY` | Sarvam workspace API key. |
| `SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID` | Sarvam organization and workspace IDs. |
| `SARVAM_AGENT_ID`, `SARVAM_AGENT_VERSION` | Agent ID and the positive integer version to call. |
| `SARVAM_CONNECTION_ID`, `SARVAM_PHONE_NUMBER` | Telephony connection ID and the agent’s outgoing E.164 number. |
| `SARVAM_WEBHOOK_URL` | Public HTTPS URL that routes to `POST /webhooks/sarvam`. |
| `SARVAM_TEST_RECIPIENT` | Optional E.164 number you control. Overrides the order’s destination for every call while set. |

The seeded orders use fictional numbers. To run a live test with a seeded order, set `SARVAM_TEST_RECIPIENT` to a number you’re authorized to call. Otherwise, Sarvam mode uses the retailer number stored on the order and rejects the seeded fictional destinations. Use `COMPLAINT_DB_PATH` with a separate database for provider testing. A new callback requires an order without an existing complaint.

Route only `/webhooks/sarvam` through the public ingress. The local demo dashboard endpoints have no authentication. The webhook checks a per-call random token echoed in Sarvam’s metadata and matches the attempt ID once recorded. Duplicate deliveries acknowledge the original result. The worker does not redial an attempt on startup. A call awaiting its webhook stays in `calling`.

Configure the Sarvam agent to emit `outcome` as `replacement` or `escalated` and optionally `agent_message` with the resolution it told the retailer. The dashboard stores the webhook transcript in turn order and uses the agent’s spoken turns if `agent_message` is absent. A connected call without a recognized decision is routed to support. Unanswered, busy, and failed calls appear as `failed`. For the provider contract, see [Start an outbound call](https://docs.sarvam.ai/voice-agents/api/instant-outbound/create) and [Instant outbound webhook](https://docs.sarvam.ai/voice-agents/api/instant-outbound/webhook-payload).

## Tests

Run these commands from `backend` after creating the virtual environment. The Sarvam tests use a mocked HTTP transport and place no calls.

### macOS and Linux

```sh
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m pytest -q
```

### Windows PowerShell

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
```
