CREATE TABLE master_absences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  master_id INTEGER NOT NULL,
  absence_type TEXT NOT NULL CHECK (absence_type IN ('day_off', 'vacation', 'sick')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (master_id) REFERENCES service_masters(id) ON DELETE CASCADE,
  CHECK (start_date <= end_date)
);

CREATE INDEX idx_master_absences_master_dates
  ON master_absences (master_id, start_date, end_date);
