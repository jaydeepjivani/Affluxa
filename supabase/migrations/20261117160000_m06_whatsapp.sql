-- M06 WhatsApp Notification System
-- Extends M09 notification_queue stub and M05 affiliate_notification_settings.
-- Rollback (destructive): drop M06 tables/functions; restore stub enqueue if needed.

-- ---------------------------------------------------------------------------
-- M06.1 GREEN-API settings (secrets encrypted server-side; never SELECT plaintext)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instance_id text NOT NULL DEFAULT '',
  api_url text NOT NULL DEFAULT 'https://api.green-api.com',
  token_encrypted text,
  token_last4 text,
  webhook_secret_hash text,
  connection_status text NOT NULL DEFAULT 'unknown'
    CHECK (connection_status IN ('unknown', 'connected', 'disconnected', 'error')),
  last_tested_at timestamptz,
  last_error_redacted text,
  is_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT whatsapp_settings_singleton CHECK (id IS NOT NULL)
);

-- Enforce at most one settings row via unique constant.
CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_settings_singleton_idx
  ON public.whatsapp_settings ((true));

DROP TRIGGER IF EXISTS trg_whatsapp_settings_set_updated_at ON public.whatsapp_settings;
CREATE TRIGGER trg_whatsapp_settings_set_updated_at
  BEFORE UPDATE ON public.whatsapp_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.whatsapp_settings IS
  'M06.1 GREEN-API connection settings. token_encrypted never returned to clients.';

ALTER TABLE public.whatsapp_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_settings FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.whatsapp_settings FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.whatsapp_settings TO authenticated;

DROP POLICY IF EXISTS whatsapp_settings_admin_all ON public.whatsapp_settings;
CREATE POLICY whatsapp_settings_admin_all
  ON public.whatsapp_settings
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ---------------------------------------------------------------------------
-- M06.2 Extend affiliate notification preferences (verification + event prefs)
-- ---------------------------------------------------------------------------
ALTER TABLE public.affiliate_notification_settings
  ADD COLUMN IF NOT EXISTS event_preferences jsonb NOT NULL DEFAULT '{"lead.sold": true}'::jsonb,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS verification_code_hash text,
  ADD COLUMN IF NOT EXISTS verification_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_verification_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS consent_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS admin_suspension_reason text;

COMMENT ON COLUMN public.affiliate_notification_settings.event_preferences IS
  'Per-event opt-in map; admin_suspended still overrides all delivery.';

-- ---------------------------------------------------------------------------
-- M06.3 Templates + macros
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_macros (
  key text PRIMARY KEY,
  description text NOT NULL,
  example_value text,
  allows_pii boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

INSERT INTO public.notification_macros (key, description, example_value, allows_pii) VALUES
  ('affiliate_id', 'Affiliate company UUID', '00000000-0000-4000-8000-000000000001', false),
  ('affiliate_name', 'Affiliate company display name', 'Acme Media', false),
  ('campaign_id', 'Campaign UUID', '00000000-0000-4000-8000-000000000002', false),
  ('external_lead_id', 'External lead identity (no customer PII)', 'lead-123', false),
  ('event_id', 'Source event id', 'evt-1', false),
  ('payout', 'Sold payout amount', '25.00', false),
  ('currency', 'Payout currency', 'USD', false),
  ('timestamp', 'Event timestamp ISO-8601', '2026-11-17T12:00:00.000Z', false)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.notification_macros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_macros FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.notification_macros FROM anon, authenticated;
GRANT SELECT ON TABLE public.notification_macros TO authenticated;

DROP POLICY IF EXISTS notification_macros_admin_select ON public.notification_macros;
CREATE POLICY notification_macros_admin_select
  ON public.notification_macros
  FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE TABLE IF NOT EXISTS public.notification_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  event_type text NOT NULL DEFAULT 'lead.sold',
  body text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'archived')),
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT notification_templates_name_unique UNIQUE (name)
);

DROP TRIGGER IF EXISTS trg_notification_templates_set_updated_at ON public.notification_templates;
CREATE TRIGGER trg_notification_templates_set_updated_at
  BEFORE UPDATE ON public.notification_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.notification_template_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.notification_templates (id) ON DELETE CASCADE,
  version integer NOT NULL,
  body text NOT NULL,
  status text NOT NULL,
  changed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  change_note text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT notification_template_versions_unique UNIQUE (template_id, version)
);

ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_templates FORCE ROW LEVEL SECURITY;
ALTER TABLE public.notification_template_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_template_versions FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.notification_templates FROM anon, authenticated;
REVOKE ALL ON TABLE public.notification_template_versions FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.notification_templates TO authenticated;
GRANT SELECT, INSERT ON TABLE public.notification_template_versions TO authenticated;

DROP POLICY IF EXISTS notification_templates_admin_all ON public.notification_templates;
CREATE POLICY notification_templates_admin_all
  ON public.notification_templates
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS notification_template_versions_admin_all
  ON public.notification_template_versions;
CREATE POLICY notification_template_versions_admin_all
  ON public.notification_template_versions
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ---------------------------------------------------------------------------
-- M06.4 Notification rules
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  event_type text NOT NULL DEFAULT 'lead.sold',
  enabled boolean NOT NULL DEFAULT true,
  template_id uuid NOT NULL REFERENCES public.notification_templates (id),
  campaign_ids uuid[] NOT NULL DEFAULT '{}',
  require_verified boolean NOT NULL DEFAULT true,
  require_opt_in boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT notification_rules_name_unique UNIQUE (name)
);

DROP TRIGGER IF EXISTS trg_notification_rules_set_updated_at ON public.notification_rules;
CREATE TRIGGER trg_notification_rules_set_updated_at
  BEFORE UPDATE ON public.notification_rules
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.notification_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_rules FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.notification_rules FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.notification_rules TO authenticated;

DROP POLICY IF EXISTS notification_rules_admin_all ON public.notification_rules;
CREATE POLICY notification_rules_admin_all
  ON public.notification_rules
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ---------------------------------------------------------------------------
-- M06.5/M06.6 Extend notification_queue + logs/status history
-- ---------------------------------------------------------------------------
ALTER TABLE public.notification_queue
  ADD COLUMN IF NOT EXISTS affiliate_id uuid REFERENCES public.affiliate_companies (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS campaign_id uuid,
  ADD COLUMN IF NOT EXISTS template_id uuid REFERENCES public.notification_templates (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rule_id uuid REFERENCES public.notification_rules (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS phone_redacted text,
  ADD COLUMN IF NOT EXISTS rendered_body_redacted text,
  ADD COLUMN IF NOT EXISTS provider_message_id text,
  ADD COLUMN IF NOT EXISTS delivery_status text NOT NULL DEFAULT 'queued'
    CHECK (delivery_status IN (
      'queued', 'skipped', 'accepted', 'sent', 'delivered', 'read', 'failed', 'dead_letter'
    )),
  ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  ADD COLUMN IF NOT EXISTS locked_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_error_redacted text,
  ADD COLUMN IF NOT EXISTS max_attempts integer NOT NULL DEFAULT 5;

CREATE INDEX IF NOT EXISTS notification_queue_claim_idx
  ON public.notification_queue (status, next_attempt_at)
  WHERE status IN ('pending', 'failed');

CREATE INDEX IF NOT EXISTS notification_queue_provider_msg_idx
  ON public.notification_queue (provider_message_id)
  WHERE provider_message_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.notification_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id uuid REFERENCES public.notification_queue (id) ON DELETE SET NULL,
  affiliate_id uuid,
  event_type text NOT NULL,
  event_id text,
  template_id uuid,
  phone_redacted text,
  attempt integer NOT NULL DEFAULT 1,
  request_redacted jsonb NOT NULL DEFAULT '{}'::jsonb,
  response_redacted jsonb NOT NULL DEFAULT '{}'::jsonb,
  outcome text NOT NULL
    CHECK (outcome IN (
      'queued', 'skipped', 'accepted', 'sent', 'delivered', 'read', 'failed', 'dead_letter', 'duplicate'
    )),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS notification_logs_search_idx
  ON public.notification_logs (affiliate_id, event_type, outcome, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id uuid NOT NULL REFERENCES public.notification_queue (id) ON DELETE CASCADE,
  provider_message_id text,
  from_status text,
  to_status text NOT NULL,
  provider_event_id text,
  raw_redacted jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT notification_status_history_provider_event_unique
    UNIQUE (provider_message_id, provider_event_id)
);

CREATE INDEX IF NOT EXISTS notification_status_history_queue_idx
  ON public.notification_status_history (queue_id, occurred_at DESC);

ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.notification_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_status_history FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.notification_logs FROM anon, authenticated;
REVOKE ALL ON TABLE public.notification_status_history FROM anon, authenticated;
GRANT SELECT ON TABLE public.notification_logs TO authenticated;
GRANT SELECT ON TABLE public.notification_status_history TO authenticated;

DROP POLICY IF EXISTS notification_logs_admin_select ON public.notification_logs;
CREATE POLICY notification_logs_admin_select
  ON public.notification_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- Affiliates must NOT SELECT raw notification_logs (may contain request/response
-- payloads). Limited delivery history remains via M05 affiliate portal summaries.
DROP POLICY IF EXISTS notification_logs_affiliate_select ON public.notification_logs;

DROP POLICY IF EXISTS notification_status_history_admin_select
  ON public.notification_status_history;
CREATE POLICY notification_status_history_admin_select
  ON public.notification_status_history
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- ---------------------------------------------------------------------------
-- Enqueue RPC: keep idempotent; enrich payload when available
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.enqueue_sold_whatsapp_notification(uuid, uuid, text, text);

CREATE OR REPLACE FUNCTION public.enqueue_sold_whatsapp_notification(
  p_integration_id uuid,
  p_lead_id uuid,
  p_external_lead_id text,
  p_event_id text,
  p_affiliate_id uuid DEFAULT NULL,
  p_campaign_id uuid DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted integer := 0;
BEGIN
  INSERT INTO public.notification_queue (
    integration_id, lead_id, external_lead_id, event_id, event_type, status,
    delivery_status, affiliate_id, campaign_id, payload_redacted
  ) VALUES (
    p_integration_id, p_lead_id, p_external_lead_id, p_event_id, 'lead.sold', 'pending',
    'queued', p_affiliate_id, p_campaign_id,
    jsonb_build_object(
      'external_lead_id', p_external_lead_id,
      'event_id', p_event_id,
      'affiliate_id', p_affiliate_id,
      'campaign_id', p_campaign_id
    )
  )
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS inserted = ROW_COUNT;
  IF inserted > 0 THEN
    RETURN 'queued';
  END IF;
  RETURN 'duplicate';
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_sold_whatsapp_notification(uuid, uuid, text, text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enqueue_sold_whatsapp_notification(uuid, uuid, text, text, uuid, uuid) TO service_role;

-- Claim batch for worker (SKIP LOCKED). Also reclaim stale processing locks (>15m).
DROP FUNCTION IF EXISTS public.claim_notification_queue_batch(integer);
CREATE OR REPLACE FUNCTION public.claim_notification_queue_batch(
  p_limit integer DEFAULT 10,
  p_stale_after interval DEFAULT interval '15 minutes'
)
RETURNS SETOF public.notification_queue
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH picked AS (
    SELECT id
    FROM public.notification_queue
    WHERE (
        status IN ('pending', 'failed')
        AND next_attempt_at <= timezone('utc', now())
        AND attempts < max_attempts
      )
      OR (
        status = 'processing'
        AND locked_at IS NOT NULL
        AND locked_at < timezone('utc', now()) - p_stale_after
        AND attempts < max_attempts
      )
    ORDER BY next_attempt_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 10), 100))
  )
  UPDATE public.notification_queue q
  SET status = 'processing',
      locked_at = timezone('utc', now()),
      attempts = q.attempts + 1,
      updated_at = timezone('utc', now())
  FROM picked
  WHERE q.id = picked.id
  RETURNING q.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_notification_queue_batch(integer, interval) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_notification_queue_batch(integer, interval) TO service_role;

COMMENT ON FUNCTION public.claim_notification_queue_batch(integer, interval) IS
  'M06.5 worker claim with SKIP LOCKED + stale processing reclaim; service_role only.';
