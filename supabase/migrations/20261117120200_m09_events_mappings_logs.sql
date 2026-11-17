-- M09.4/M09.6/M09.8 Field mappings, integration events, replay + request logs.

CREATE TABLE IF NOT EXISTS public.integration_field_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id uuid NOT NULL REFERENCES public.integrations (id) ON DELETE CASCADE,
  source_path text NOT NULL,
  target_path text NOT NULL,
  value_type text NOT NULL DEFAULT 'string'
    CHECK (value_type IN ('string', 'number', 'boolean', 'datetime', 'json')),
  required boolean NOT NULL DEFAULT false,
  default_value text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT integration_field_mappings_source_not_blank CHECK (length(trim(source_path)) > 0),
  CONSTRAINT integration_field_mappings_target_not_blank CHECK (length(trim(target_path)) > 0),
  CONSTRAINT integration_field_mappings_unique UNIQUE (integration_id, source_path, target_path)
);

CREATE INDEX IF NOT EXISTS integration_field_mappings_integration_id_idx
  ON public.integration_field_mappings (integration_id);

DROP TRIGGER IF EXISTS trg_integration_field_mappings_set_updated_at ON public.integration_field_mappings;
CREATE TRIGGER trg_integration_field_mappings_set_updated_at
  BEFORE UPDATE ON public.integration_field_mappings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.integration_status_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id uuid NOT NULL REFERENCES public.integrations (id) ON DELETE CASCADE,
  source_status text NOT NULL,
  target_status text NOT NULL
    CHECK (target_status IN ('created', 'accepted', 'filtered', 'sold', 'rejected', 'corrected')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT integration_status_mappings_unique UNIQUE (integration_id, source_status)
);

CREATE TABLE IF NOT EXISTS public.integration_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id uuid NOT NULL REFERENCES public.integrations (id) ON DELETE CASCADE,
  event_id text NOT NULL,
  event_type text NOT NULL,
  external_lead_id text NOT NULL,
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  payload_redacted jsonb NOT NULL DEFAULT '{}'::jsonb,
  side_effects jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT integration_events_unique UNIQUE (integration_id, event_id)
);

CREATE INDEX IF NOT EXISTS integration_events_external_lead_id_idx
  ON public.integration_events (integration_id, external_lead_id);
CREATE INDEX IF NOT EXISTS integration_events_received_at_idx
  ON public.integration_events (received_at DESC);

CREATE TABLE IF NOT EXISTS public.integration_replay_guard (
  integration_id uuid NOT NULL REFERENCES public.integrations (id) ON DELETE CASCADE,
  request_id text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (integration_id, request_id)
);

CREATE INDEX IF NOT EXISTS integration_replay_guard_expires_at_idx
  ON public.integration_replay_guard (expires_at);

CREATE TABLE IF NOT EXISTS public.integration_request_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id uuid NOT NULL REFERENCES public.integrations (id) ON DELETE CASCADE,
  request_id text NOT NULL,
  method text NOT NULL,
  path text NOT NULL,
  status_code integer NOT NULL,
  outcome text NOT NULL
    CHECK (outcome IN ('success', 'duplicate', 'rejected', 'error')),
  error_code text,
  duration_ms integer NOT NULL DEFAULT 0,
  received_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  metadata_redacted jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS integration_request_logs_lookup_idx
  ON public.integration_request_logs (integration_id, request_id);
CREATE INDEX IF NOT EXISTS integration_request_logs_received_at_idx
  ON public.integration_request_logs (received_at DESC);
CREATE INDEX IF NOT EXISTS integration_request_logs_outcome_idx
  ON public.integration_request_logs (outcome);

COMMENT ON TABLE public.integration_request_logs IS
  'Searchable integration request metadata with secrets/PII redacted (M09.8).';

ALTER TABLE public.integration_field_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_field_mappings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.integration_status_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_status_mappings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.integration_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.integration_replay_guard ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_replay_guard FORCE ROW LEVEL SECURITY;
ALTER TABLE public.integration_request_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_request_logs FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.integration_field_mappings FROM anon, authenticated;
REVOKE ALL ON TABLE public.integration_status_mappings FROM anon, authenticated;
REVOKE ALL ON TABLE public.integration_events FROM anon, authenticated;
REVOKE ALL ON TABLE public.integration_replay_guard FROM anon, authenticated;
REVOKE ALL ON TABLE public.integration_request_logs FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.integration_field_mappings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.integration_status_mappings TO authenticated;
GRANT SELECT ON TABLE public.integration_events TO authenticated;
GRANT SELECT ON TABLE public.integration_request_logs TO authenticated;

DROP POLICY IF EXISTS integration_field_mappings_admin_all ON public.integration_field_mappings;
CREATE POLICY integration_field_mappings_admin_all
  ON public.integration_field_mappings
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS integration_status_mappings_admin_all ON public.integration_status_mappings;
CREATE POLICY integration_status_mappings_admin_all
  ON public.integration_status_mappings
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS integration_events_admin_select ON public.integration_events;
CREATE POLICY integration_events_admin_select
  ON public.integration_events
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS integration_request_logs_admin_select ON public.integration_request_logs;
CREATE POLICY integration_request_logs_admin_select
  ON public.integration_request_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- replay_guard: service-role only (no authenticated policies)
