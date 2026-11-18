-- Example CI4 outbox table (run inside the existing CI4 database).
-- AFFLUXA outage must never block the main lead transaction.

CREATE TABLE IF NOT EXISTS affluxa_outbox (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event_id VARCHAR(64) NOT NULL,
  event_type VARCHAR(64) NOT NULL,
  external_lead_id VARCHAR(64) NOT NULL,
  payload_json LONGTEXT NOT NULL,
  status ENUM('pending','delivered','dead_letter') NOT NULL DEFAULT 'pending',
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  next_attempt_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_error VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  delivered_at DATETIME NULL,
  UNIQUE KEY uq_affluxa_outbox_event_id (event_id),
  KEY idx_affluxa_outbox_poll (status, next_attempt_at)
);
