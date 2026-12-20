ALTER TABLE business_schedule
  ADD COLUMN post_count INTEGER NOT NULL DEFAULT 2
  CHECK (post_count BETWEEN 1 AND 10);

ALTER TABLE service_requests
  ADD COLUMN scheduled_end_at TEXT;

ALTER TABLE service_requests
  ADD COLUMN scheduled_duration_minutes INTEGER;

ALTER TABLE service_requests
  ADD COLUMN service_post INTEGER;

UPDATE service_requests
SET scheduled_duration_minutes = 60,
    scheduled_end_at = strftime(
      '%Y-%m-%dT%H:%M:%fZ',
      scheduled_at,
      '+60 minutes'
    ),
    service_post = 1
WHERE scheduled_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_service_requests_schedule_range
  ON service_requests(status, scheduled_at, scheduled_end_at, service_post);

DROP INDEX IF EXISTS idx_service_requests_active_schedule;

CREATE UNIQUE INDEX IF NOT EXISTS idx_service_requests_active_schedule_post
  ON service_requests(scheduled_at, service_post)
  WHERE scheduled_at IS NOT NULL
    AND status IN ('accepted', 'in_progress');
