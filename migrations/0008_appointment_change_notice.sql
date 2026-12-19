ALTER TABLE business_schedule
  ADD COLUMN change_notice_hours INTEGER NOT NULL DEFAULT 2
  CHECK (change_notice_hours BETWEEN 0 AND 168);
