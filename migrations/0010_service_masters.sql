CREATE TABLE service_masters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  telegram_user_id TEXT UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1
    CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE service_requests ADD COLUMN assigned_master_id INTEGER
  REFERENCES service_masters(id);

CREATE INDEX idx_service_masters_active
  ON service_masters(is_active, name);

CREATE INDEX idx_service_requests_master_schedule
  ON service_requests(assigned_master_id, status, scheduled_at, scheduled_end_at);

CREATE UNIQUE INDEX idx_service_requests_active_master_start
  ON service_requests(scheduled_at, assigned_master_id)
  WHERE scheduled_at IS NOT NULL
    AND assigned_master_id IS NOT NULL
    AND status IN ('accepted', 'in_progress');
