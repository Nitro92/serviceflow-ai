CREATE TABLE IF NOT EXISTS business_schedule (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  work_days_json TEXT NOT NULL DEFAULT '[1,2,3,4,5,6]',
  slot_times_json TEXT NOT NULL DEFAULT '["10:00","12:00","14:00","16:00"]',
  horizon_days INTEGER NOT NULL DEFAULT 14
    CHECK (horizon_days BETWEEN 1 AND 60),
  slot_limit INTEGER NOT NULL DEFAULT 12
    CHECK (slot_limit BETWEEN 1 AND 30),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO business_schedule (
  id,
  work_days_json,
  slot_times_json,
  horizon_days,
  slot_limit
)
VALUES (
  1,
  '[1,2,3,4,5,6]',
  '["10:00","12:00","14:00","16:00"]',
  14,
  12
);
