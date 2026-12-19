ALTER TABLE service_requests
  ADD COLUMN customer_cancelled_at TEXT;

ALTER TABLE service_requests
  ADD COLUMN customer_cancel_reason TEXT;
