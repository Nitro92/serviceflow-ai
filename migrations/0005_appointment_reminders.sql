ALTER TABLE service_requests
  ADD COLUMN reminder_24h_sent_at TEXT;

ALTER TABLE service_requests
  ADD COLUMN reminder_2h_sent_at TEXT;

CREATE INDEX IF NOT EXISTS idx_service_requests_upcoming_reminders
  ON service_requests(status, scheduled_at)
  WHERE scheduled_at IS NOT NULL;
