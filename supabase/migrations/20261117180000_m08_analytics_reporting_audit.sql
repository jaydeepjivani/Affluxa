-- M08 Analytics, Reporting & Audit
-- Indexes for reporting ranges, audit explorer filters, and retention notes.
-- Rollback: DROP INDEX / COMMENT statements below; no destructive table drops.

-- Lead projection reporting helpers
CREATE INDEX IF NOT EXISTS leads_affiliate_occurred_idx
  ON public.leads (affiliate_id, source_occurred_at DESC)
  WHERE affiliate_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS leads_campaign_status_idx
  ON public.leads (campaign_id, status)
  WHERE campaign_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS leads_status_sold_at_idx
  ON public.leads (status, sold_at DESC)
  WHERE sold_at IS NOT NULL;

-- Rotator click / conversion reporting
CREATE INDEX IF NOT EXISTS rotator_clicks_business_date_idx
  ON public.rotator_clicks (rotator_id, business_date, destination_id);

CREATE INDEX IF NOT EXISTS rotator_conversions_business_date_idx
  ON public.rotator_conversions (rotator_id, business_date, destination_id);

-- Postback log search
CREATE INDEX IF NOT EXISTS postback_logs_affiliate_created_idx
  ON public.postback_logs (affiliate_id, created_at DESC);

CREATE INDEX IF NOT EXISTS postback_logs_outcome_created_idx
  ON public.postback_logs (outcome, created_at DESC);

-- WhatsApp operational reporting
CREATE INDEX IF NOT EXISTS notification_queue_delivery_status_idx
  ON public.notification_queue (delivery_status, updated_at DESC);

CREATE INDEX IF NOT EXISTS notification_logs_affiliate_created_idx
  ON public.notification_logs (affiliate_id, created_at DESC);

-- Finance reporting
CREATE INDEX IF NOT EXISTS affiliate_invoices_status_period_idx
  ON public.affiliate_invoices (invoice_status, period_start, period_end);

CREATE INDEX IF NOT EXISTS affiliate_invoices_payment_status_idx
  ON public.affiliate_invoices (payment_status)
  WHERE payment_status IS NOT NULL;

-- Audit explorer: action + metadata correlation filter support
CREATE INDEX IF NOT EXISTS admin_audit_logs_action_created_idx
  ON public.admin_audit_logs (action, created_at DESC);

CREATE INDEX IF NOT EXISTS admin_audit_logs_metadata_gin_idx
  ON public.admin_audit_logs USING gin (metadata jsonb_path_ops);

COMMENT ON TABLE public.admin_audit_logs IS
  'Append-oriented audit trail for sensitive admin actions. Retention target 365 days. No authenticated UPDATE/DELETE; service-role retention only (M08.7).';

COMMENT ON INDEX public.leads_affiliate_occurred_idx IS
  'M08 reporting: affiliate period aggregates (p95 target documented in reporting-metrics).';
