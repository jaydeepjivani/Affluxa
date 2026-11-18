-- M09.1 Integration registry + credential lifecycle.
-- Rollback: DROP TABLE integration_api_keys; DROP TABLE integrations;

CREATE TABLE IF NOT EXISTS public.integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive', 'suspended')),
  description text NOT NULL DEFAULT '',
  ip_allowlist jsonb NOT NULL DEFAULT '[]'::jsonb,
  rate_limit_per_minute integer NOT NULL DEFAULT 120
    CHECK (rate_limit_per_minute BETWEEN 1 AND 10000),
  permissions jsonb NOT NULL DEFAULT '["leads.write","events.write","health.read"]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT integrations_name_not_blank CHECK (length(trim(name)) > 0),
  CONSTRAINT integrations_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT integrations_slug_unique UNIQUE (slug)
);

CREATE INDEX IF NOT EXISTS integrations_status_idx ON public.integrations (status);

DROP TRIGGER IF EXISTS trg_integrations_set_updated_at ON public.integrations;
CREATE TRIGGER trg_integrations_set_updated_at
  BEFORE UPDATE ON public.integrations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.integrations IS
  'Server-to-server integration registry (CI4 and future sources). M09.1';

CREATE TABLE IF NOT EXISTS public.integration_api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id uuid NOT NULL REFERENCES public.integrations (id) ON DELETE CASCADE,
  key_id text NOT NULL,
  secret_hash text NOT NULL,
  secret_encrypted text NOT NULL,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'revoked', 'rotated')),
  label text NOT NULL DEFAULT '',
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  revoked_at timestamptz,
  CONSTRAINT integration_api_keys_key_id_unique UNIQUE (key_id),
  CONSTRAINT integration_api_keys_key_id_not_blank CHECK (length(trim(key_id)) > 0),
  CONSTRAINT integration_api_keys_secret_hash_not_blank CHECK (length(trim(secret_hash)) > 0)
);

CREATE INDEX IF NOT EXISTS integration_api_keys_integration_id_idx
  ON public.integration_api_keys (integration_id);
CREATE INDEX IF NOT EXISTS integration_api_keys_status_idx
  ON public.integration_api_keys (status);

COMMENT ON TABLE public.integration_api_keys IS
  'Per-integration HMAC key IDs. Plaintext secret shown once at creation; stored encrypted + hashed.';
COMMENT ON COLUMN public.integration_api_keys.secret_encrypted IS
  'AES-GCM ciphertext for server-side HMAC verification. Never returned via API.';

ALTER TABLE public.integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integrations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.integration_api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_api_keys FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.integrations FROM anon, authenticated;
REVOKE ALL ON TABLE public.integration_api_keys FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.integrations TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.integration_api_keys TO authenticated;

DROP POLICY IF EXISTS integrations_admin_all ON public.integrations;
CREATE POLICY integrations_admin_all
  ON public.integrations
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS integration_api_keys_admin_select ON public.integration_api_keys;
CREATE POLICY integration_api_keys_admin_select
  ON public.integration_api_keys
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS integration_api_keys_admin_insert ON public.integration_api_keys;
CREATE POLICY integration_api_keys_admin_insert
  ON public.integration_api_keys
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS integration_api_keys_admin_update ON public.integration_api_keys;
CREATE POLICY integration_api_keys_admin_update
  ON public.integration_api_keys
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Affiliates must never read integration credentials.
COMMENT ON POLICY integrations_admin_all ON public.integrations IS
  'Admin-only; affiliates have no SELECT policy.';
