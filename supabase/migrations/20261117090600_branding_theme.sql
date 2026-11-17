-- M01.6: Branding theme colors + asset registry with private storage rules.

CREATE TABLE IF NOT EXISTS public.branding_theme (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  primary_color text NOT NULL DEFAULT '#2F6B4F',
  secondary_color text NOT NULL DEFAULT '#1C3228',
  accent_color text NOT NULL DEFAULT '#C4A35A',
  background_color text NOT NULL DEFAULT '#F4EFE6',
  text_color text NOT NULL DEFAULT '#142019',
  sidebar_color text NOT NULL DEFAULT '#0F1C17',
  button_color text NOT NULL DEFAULT '#2F6B4F',
  link_color text NOT NULL DEFAULT '#2F6B4F',
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT branding_theme_hex_primary CHECK (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT branding_theme_hex_secondary CHECK (secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT branding_theme_hex_accent CHECK (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT branding_theme_hex_background CHECK (background_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT branding_theme_hex_text CHECK (text_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT branding_theme_hex_sidebar CHECK (sidebar_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT branding_theme_hex_button CHECK (button_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT branding_theme_hex_link CHECK (link_color ~ '^#[0-9A-Fa-f]{6}$')
);

DROP TRIGGER IF EXISTS trg_branding_theme_set_updated_at ON public.branding_theme;
CREATE TRIGGER trg_branding_theme_set_updated_at
  BEFORE UPDATE ON public.branding_theme
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.system_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_key text NOT NULL CHECK (
    asset_key IN (
      'logo_login',
      'logo_navigation',
      'logo_light',
      'logo_dark',
      'logo_email',
      'favicon',
      'avatar_default'
    )
  ),
  storage_path text NOT NULL,
  content_type text NOT NULL,
  byte_size integer NOT NULL CHECK (byte_size > 0 AND byte_size <= 5242880),
  is_private boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT system_assets_content_type_allowed CHECK (
    content_type IN ('image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/x-icon')
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS system_assets_asset_key_uidx ON public.system_assets (asset_key);

DROP TRIGGER IF EXISTS trg_system_assets_set_updated_at ON public.system_assets;
CREATE TRIGGER trg_system_assets_set_updated_at
  BEFORE UPDATE ON public.system_assets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.branding_theme ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branding_theme FORCE ROW LEVEL SECURITY;
ALTER TABLE public.system_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_assets FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.branding_theme FROM anon;
REVOKE ALL ON TABLE public.system_assets FROM anon;
GRANT SELECT ON TABLE public.branding_theme TO authenticated;
GRANT UPDATE ON TABLE public.branding_theme TO authenticated;
GRANT SELECT ON TABLE public.system_assets TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.system_assets TO authenticated;

DROP POLICY IF EXISTS branding_theme_select_authenticated ON public.branding_theme;
CREATE POLICY branding_theme_select_authenticated
  ON public.branding_theme FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS branding_theme_admin_update ON public.branding_theme;
CREATE POLICY branding_theme_admin_update
  ON public.branding_theme FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS system_assets_admin_all ON public.system_assets;
CREATE POLICY system_assets_admin_all
  ON public.system_assets FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS system_assets_authenticated_select_metadata ON public.system_assets;
CREATE POLICY system_assets_authenticated_select_metadata
  ON public.system_assets FOR SELECT TO authenticated USING (true);

INSERT INTO public.branding_theme (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
