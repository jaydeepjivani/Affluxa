-- M01.5: System configuration singleton + change history for audit.

CREATE TABLE IF NOT EXISTS public.system_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  system_name text NOT NULL DEFAULT 'AFFLUXA',
  tagline text NOT NULL DEFAULT 'Connect. Track. Optimize. Grow.',
  description text NOT NULL DEFAULT '',
  support_email text,
  support_phone text,
  website_url text,
  copyright_text text NOT NULL DEFAULT '',
  footer_links jsonb NOT NULL DEFAULT '[]'::jsonb,
  timezone text NOT NULL DEFAULT 'UTC',
  currency text NOT NULL DEFAULT 'USD',
  date_format text NOT NULL DEFAULT 'YYYY-MM-DD',
  number_format text NOT NULL DEFAULT 'en-US',
  language text NOT NULL DEFAULT 'en',
  theme_mode text NOT NULL DEFAULT 'system' CHECK (theme_mode IN ('light', 'dark', 'system')),
  maintenance_mode boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT system_settings_name_not_blank CHECK (length(trim(system_name)) > 0)
);

DROP TRIGGER IF EXISTS trg_system_settings_set_updated_at ON public.system_settings;
CREATE TRIGGER trg_system_settings_set_updated_at
  BEFORE UPDATE ON public.system_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.system_settings_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS system_settings_history_created_at_idx
  ON public.system_settings_history (created_at DESC);

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings_history FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.system_settings FROM anon;
REVOKE ALL ON TABLE public.system_settings_history FROM anon;
GRANT SELECT ON TABLE public.system_settings TO authenticated;
GRANT UPDATE ON TABLE public.system_settings TO authenticated;
GRANT SELECT, INSERT ON TABLE public.system_settings_history TO authenticated;
GRANT INSERT ON TABLE public.admin_audit_logs TO authenticated;

DROP POLICY IF EXISTS system_settings_select_authenticated ON public.system_settings;
CREATE POLICY system_settings_select_authenticated
  ON public.system_settings
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS system_settings_admin_update ON public.system_settings;
CREATE POLICY system_settings_admin_update
  ON public.system_settings
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS system_settings_history_admin_select ON public.system_settings_history;
CREATE POLICY system_settings_history_admin_select
  ON public.system_settings_history
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS system_settings_history_admin_insert ON public.system_settings_history;
CREATE POLICY system_settings_history_admin_insert
  ON public.system_settings_history
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS admin_audit_logs_admin_insert ON public.admin_audit_logs;
CREATE POLICY admin_audit_logs_admin_insert
  ON public.admin_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

INSERT INTO public.system_settings (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;
