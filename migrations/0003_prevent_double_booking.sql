CREATE UNIQUE INDEX IF NOT EXISTS idx_service_requests_active_schedule
ON service_requests(scheduled_at)
WHERE scheduled_at IS NOT NULL
  AND status IN ('accepted', 'in_progress');
