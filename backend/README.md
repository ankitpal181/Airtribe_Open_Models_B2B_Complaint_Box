# Fragrances Complaint Box

A FastAPI demo for order complaints from fragrance retailers. The backend creates one complaint per order, schedules a mock callback 30 seconds later, and stores the result in SQLite for the wholesaler’s dashboard.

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

The mock adapter uses fictional phone numbers and has TODOs for Sarvam call initiation and result ingestion. Replacement and support follow-up are recorded as outcomes for the wholesaler’s team.

## Tests

Run these commands from `backend` after creating the virtual environment.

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
