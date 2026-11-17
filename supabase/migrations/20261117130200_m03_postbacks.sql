-- M03.6/M03.7 Postback configuration, dispatch logs (admin-managed; affiliate UI in M05).
-- Rollback:
--   DROP TABLE public.postback_logs;
--   DROP TABLE public.postback_configs;

CREATE TABLE IF NOT EXISTS public.postback_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id uuid NOT NULL REFERENCES public.affiliate_companies (id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.campaigns (id) ON DELETE SET NULL,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'disabled')),
  url_template text NOT NULL,
  fire_on text[] NOT NULL DEFAULT '{}'::text[],
  http_method text NOT NULL DEFAULT 'GET'
    CHECK (http_method IN ('GET', 'POST')),
  secret_header_name text,
  secret_encrypted text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT postback_configs_name_not_blank CHECK (length(trim(name)) > 0),
  CONSTRAINT postback_configs_name_length CHECK (char_length(name) <= 200),
  CONSTRAINT postback_configs_url_https CHECK (url_template ~* '^https://'),
  CONSTRAINT postback_configs_fire_on_not_empty CHECK (cardinality(fire_on) > 0)
);

CREATE INDEX IF NOT EXISTS postback_configs_affiliate_idx
  ON public.postback_configs (affiliate_id);
CREATE INDEX IF NOT EXISTS postback_configs_status_idx
  ON public.postback_configs (status);

DROP TRIGGER IF EXISTS trg_postback_configs_set_updated_at ON public.postback_configs;
CREATE TRIGGER trg_postback_configs_set_updated_at
  BEFORE UPDATE ON public.postback_configs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.postback_configs IS
  'Affiliate postback URL templates with SSRF-safe https validation (M03.6). Secrets never returned after write.';
COMMENT ON COLUMN public.postback_configs.secret_encrypted IS
  'Server-side encrypted secret for optional header auth; never SELECT to clients.';

CREATE TABLE IF NOT EXISTS public.postback_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  postback_config_id uuid NOT NULL REFERENCES public.postback_configs (id) ON DELETE CASCADE,
  affiliate_id uuid NOT NULL REFERENCES public.affiliate_companies (id) ON DELETE CASCADE,
  event_id text NOT NULL,
  event_type text NOT NULL,
  external_lead_id text,
  attempt integer NOT NULL DEFAULT 1 CHECK (attempt >= 1),
  idempotency_key text NOT NULL,
  request_url_redacted text NOT NULL,
  request_method text NOT NULL CHECK (request_method IN ('GET', 'POST')),
  response_status integer,
  response_body_redacted text,
  latency_ms integer,
  outcome text NOT NULL
    CHECK (outcome IN ('success', 'failed', 'skipped', 'duplicate')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT postback_logs_idempotency_unique UNIQUE (idempotency_key)
);

CREATE INDEX IF NOT EXISTS postback_logs_config_idx
  ON public.postback_logs (postback_config_id, created_at DESC);
CREATE INDEX IF NOT EXISTS postback_logs_affiliate_idx
  ON public.postback_logs (affiliate_id, created_at DESC);
CREATE INDEX IF NOT EXISTS postback_logs_event_id_idx
  ON public.postback_logs (event_id);
CREATE INDEX IF NOT EXISTS postback_logs_outcome_idx
  ON public.postback_logs (outcome);

COMMENT ON TABLE public.postback_logs IS
  'Searchable postback dispatch history with redacted URLs/bodies (M03.7). Retries use unique idempotency keys.';

ALTER TABLE public.postback_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.postback_configs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.postback_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.postback_logs FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.postback_configs FROM anon, authenticated;
REVOKE ALL ON TABLE public.postback_logs FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.postback_configs TO authenticated;
GRANT SELECT, INSERT ON TABLE public.postback_logs TO authenticated;

-- Admin manages configs. Affiliate own-row access lands in M05.
DROP POLICY IF EXISTS postback_configs_admin_all ON public.postback_configs;
CREATE POLICY postback_configs_admin_all
  ON public.postback_configs
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS postback_logs_admin_select ON public.postback_logs;
CREATE POLICY postback_logs_admin_select
  ON public.postback_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS postback_logs_admin_insert ON public.postback_logs;
CREATE POLICY postback_logs_admin_insert
  ON public.postback_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());
