CREATE TABLE master_services (
  master_id INTEGER NOT NULL,
  service_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (master_id, service_id),
  FOREIGN KEY (master_id) REFERENCES service_masters(id) ON DELETE CASCADE,
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
);

INSERT OR IGNORE INTO master_services (master_id, service_id)
SELECT masters.id, services.id
FROM service_masters masters
CROSS JOIN services
WHERE services.is_active = 1;

CREATE INDEX idx_master_services_service
  ON master_services (service_id, master_id);
