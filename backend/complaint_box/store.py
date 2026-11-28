from contextlib import closing, contextmanager
from pathlib import Path
import sqlite3

from .sarvam import SarvamResult


DEMO_ORDERS = (
    ('FR-1001', 'Cedar Lane Perfumery', 'Amber Woods Eau de Parfum', '+12025550101'),
    ('FR-1002', 'Juniper Beauty Supply', 'Citrus Bloom Eau de Parfum', '+12025550102'),
)


class Store:
    def __init__(self, path: Path):
        self.path = path

    @contextmanager
    def connection(self):
        with closing(sqlite3.connect(self.path)) as connection, connection:
            connection.row_factory = sqlite3.Row
            connection.execute('PRAGMA foreign_keys = ON')
            yield connection

    def initialize(self):
        with self.connection() as connection:
            connection.executescript('''
                CREATE TABLE IF NOT EXISTS orders (
                    id TEXT PRIMARY KEY,
                    retailer TEXT NOT NULL,
                    product TEXT NOT NULL,
                    phone_number TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS complaints (
                    id INTEGER PRIMARY KEY,
                    order_id TEXT NOT NULL UNIQUE REFERENCES orders(id),
                    status TEXT NOT NULL CHECK (status IN ('scheduled', 'calling', 'completed', 'failed')),
                    created_at REAL NOT NULL,
                    scheduled_call_at REAL NOT NULL,
                    call_started_at REAL,
                    call_finished_at REAL,
                    transcript TEXT,
                    agent_message TEXT,
                    outcome TEXT CHECK (outcome IN ('replacement', 'escalated')),
                    error TEXT
                );
                CREATE INDEX IF NOT EXISTS complaints_due
                    ON complaints (scheduled_call_at, id) WHERE status = 'scheduled';
            ''')
            columns = {column['name'] for column in connection.execute('PRAGMA table_info(complaints)')}
            for name in ('sarvam_token', 'sarvam_attempt_id', 'sarvam_interaction_id'):
                if name not in columns:
                    connection.execute(f'ALTER TABLE complaints ADD COLUMN {name} TEXT')
            connection.execute('''
                CREATE UNIQUE INDEX IF NOT EXISTS complaints_sarvam_token
                ON complaints (sarvam_token) WHERE sarvam_token IS NOT NULL
            ''')
            connection.executemany('''
                INSERT INTO orders (id, retailer, product, phone_number)
                VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING
            ''', DEMO_ORDERS)
            connection.execute('''
                UPDATE complaints SET status = 'scheduled', call_started_at = NULL
                WHERE status = 'calling' AND sarvam_token IS NULL
            ''')

    def list_orders(self):
        with self.connection() as connection:
            return connection.execute('SELECT id, retailer, product FROM orders ORDER BY id').fetchall()

    def create_complaint(self, order_id: str, created_at: float, scheduled_at: float):
        with self.connection() as connection:
            insert = connection.execute('''
                INSERT INTO complaints (order_id, status, created_at, scheduled_call_at)
                SELECT id, 'scheduled', ?, ? FROM orders WHERE id = ?
                ON CONFLICT (order_id) DO NOTHING
            ''', (created_at, scheduled_at, order_id))
            complaint = connection.execute('''
                SELECT * FROM complaints WHERE order_id = ?
            ''', (order_id,)).fetchone()
            return complaint, insert.rowcount == 1

    def list_complaints(self):
        with self.connection() as connection:
            return connection.execute('SELECT * FROM complaints ORDER BY created_at DESC, id DESC').fetchall()

    def get_complaint(self, complaint_id: int):
        with self.connection() as connection:
            return connection.execute('SELECT * FROM complaints WHERE id = ?', (complaint_id,)).fetchone()

    def claim_due(self, now: float, sarvam_token: str | None):
        with self.connection() as connection:
            return connection.execute('''
                UPDATE complaints SET status = 'calling', call_started_at = ?, sarvam_token = ?
                WHERE id = (
                    SELECT id FROM complaints WHERE status = 'scheduled' AND scheduled_call_at <= ?
                    ORDER BY scheduled_call_at, id LIMIT 1
                )
                RETURNING id, order_id,
                    (SELECT phone_number FROM orders WHERE orders.id = complaints.order_id) AS phone_number
            ''', (now, sarvam_token, now)).fetchone()

    def complete_call(self, complaint_id: int, now: float, transcript: str,
                      agent_message: str, outcome: str):
        with self.connection() as connection:
            connection.execute('''
                UPDATE complaints SET status = 'completed', call_finished_at = ?,
                    transcript = ?, agent_message = ?, outcome = ?
                WHERE id = ?
            ''', (now, transcript, agent_message, outcome, complaint_id))

    def fail_call(self, complaint_id: int, now: float, error: str):
        with self.connection() as connection:
            connection.execute('''
                UPDATE complaints SET status = 'failed', call_finished_at = ?, error = ?
                WHERE id = ? AND status = 'calling' AND sarvam_attempt_id IS NULL
            ''', (now, error, complaint_id))

    def record_sarvam_attempt(self, complaint_id: int, attempt_id: str):
        with self.connection() as connection:
            connection.execute('''
                UPDATE complaints SET sarvam_attempt_id = ?
                WHERE id = ? AND sarvam_attempt_id IS NULL AND status = 'calling'
            ''', (attempt_id, complaint_id))

    def finish_sarvam_call(self, token: str, attempt_id: str, interaction_id: str | None,
                           result: SarvamResult, now: float) -> bool:
        with self.connection() as connection:
            updated = connection.execute('''
                UPDATE complaints SET status = ?, call_finished_at = ?, transcript = ?,
                    agent_message = ?, outcome = ?, error = ?, sarvam_attempt_id = ?,
                    sarvam_interaction_id = ?
                WHERE sarvam_token = ? AND (sarvam_attempt_id IS NULL OR sarvam_attempt_id = ?)
                    AND (status = 'calling' OR (status = 'failed' AND sarvam_attempt_id IS NULL))
            ''', (result.status, now, result.transcript, result.agent_message, result.outcome,
                  result.error, attempt_id, interaction_id, token, attempt_id))
            if updated.rowcount:
                return True
            return connection.execute('''
                SELECT 1 FROM complaints WHERE sarvam_token = ? AND sarvam_attempt_id = ?
            ''', (token, attempt_id)).fetchone() is not None
