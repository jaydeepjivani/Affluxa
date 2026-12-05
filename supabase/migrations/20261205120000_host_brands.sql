-- Host skins for leads.adafftech.com and crm.adtekneka.com.
-- Draft columns are what System Configuration edits. `published` is the live snapshot
-- the request path reads. Built-in defaults live in packages/shared/src/host-brands.ts
-- and apply when this table is empty or a host has no published snapshot.
-- Rollback: DROP TABLE public.host_brands;

CREATE TABLE IF NOT EXISTS public.host_brands (
  hostname text PRIMARY KEY,
  label text NOT NULL,
  system_name text NOT NULL,
  tagline text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  support_email text,
  support_phone text,
  copyright_text text NOT NULL DEFAULT '',
  logo_url text,
  favicon_url text,
  primary_color text NOT NULL,
  secondary_color text NOT NULL,
  accent_color text NOT NULL,
  background_color text NOT NULL,
  text_color text NOT NULL,
  sidebar_color text NOT NULL,
  button_color text NOT NULL,
  link_color text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published jsonb,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT host_brands_hostname_known CHECK (hostname IN ('leads.adafftech.com', 'crm.adtekneka.com')),
  CONSTRAINT host_brands_name_not_blank CHECK (length(trim(system_name)) > 0),
  CONSTRAINT host_brands_hex_primary CHECK (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT host_brands_hex_secondary CHECK (secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT host_brands_hex_accent CHECK (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT host_brands_hex_background CHECK (background_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT host_brands_hex_text CHECK (text_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT host_brands_hex_sidebar CHECK (sidebar_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT host_brands_hex_button CHECK (button_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT host_brands_hex_link CHECK (link_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT host_brands_logo_https CHECK (logo_url IS NULL OR logo_url ~ '^https://'),
  CONSTRAINT host_brands_favicon_https CHECK (favicon_url IS NULL OR favicon_url ~ '^https://')
);

DROP TRIGGER IF EXISTS trg_host_brands_set_updated_at ON public.host_brands;
CREATE TRIGGER trg_host_brands_set_updated_at
  BEFORE UPDATE ON public.host_brands
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.host_brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.host_brands FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.host_brands FROM anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.host_brands TO authenticated;

DROP POLICY IF EXISTS host_brands_select_authenticated ON public.host_brands;
CREATE POLICY host_brands_select_authenticated
  ON public.host_brands
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS host_brands_admin_insert ON public.host_brands;
CREATE POLICY host_brands_admin_insert
  ON public.host_brands
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS host_brands_admin_update ON public.host_brands;
CREATE POLICY host_brands_admin_update
  ON public.host_brands
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

INSERT INTO public.host_brands (
  hostname, label, system_name, tagline, description, copyright_text,
  primary_color, secondary_color, accent_color, background_color, text_color, sidebar_color, button_color, link_color,
  status, published, published_at
) VALUES
  (
    'leads.adafftech.com',
    'Adafftech',
    'Adafftech',
    'Qualified leads, tracked to the close.',
    'Lead distribution for Adafftech operators and partners.',
    '',
    '#0E7A4B', '#12352A', '#D4A017', '#F4F7F4', '#12211A', '#10261C', '#0E7A4B', '#0C6A41',
    'published',
    jsonb_build_object(
      'system_name', 'Adafftech',
      'tagline', 'Qualified leads, tracked to the close.',
      'description', 'Lead distribution for Adafftech operators and partners.',
      'support_email', NULL,
      'support_phone', NULL,
      'copyright_text', '',
      'logo_url', NULL,
      'favicon_url', NULL,
      'colors', jsonb_build_object(
        'primary_color', '#0E7A4B',
        'secondary_color', '#12352A',
        'accent_color', '#D4A017',
        'background_color', '#F4F7F4',
        'text_color', '#12211A',
        'sidebar_color', '#10261C',
        'button_color', '#0E7A4B',
        'link_color', '#0C6A41'
      )
    ),
    timezone('utc', now())
  ),
  (
    'crm.adtekneka.com',
    'Adtekneka',
    'Adtekneka',
    'Customers, campaigns, and a clear pipeline.',
    'Customer operations for Adtekneka teams.',
    '',
    '#1D4ED8', '#0F2744', '#E08A00', '#F4F7FB', '#0E1726', '#0E1C33', '#1D4ED8', '#1E40AF',
    'published',
    jsonb_build_object(
      'system_name', 'Adtekneka',
      'tagline', 'Customers, campaigns, and a clear pipeline.',
      'description', 'Customer operations for Adtekneka teams.',
      'support_email', NULL,
      'support_phone', NULL,
      'copyright_text', '',
      'logo_url', NULL,
      'favicon_url', NULL,
      'colors', jsonb_build_object(
        'primary_color', '#1D4ED8',
        'secondary_color', '#0F2744',
        'accent_color', '#E08A00',
        'background_color', '#F4F7FB',
        'text_color', '#0E1726',
        'sidebar_color', '#0E1C33',
        'button_color', '#1D4ED8',
        'link_color', '#1E40AF'
      )
    ),
    timezone('utc', now())
  )
ON CONFLICT (hostname) DO NOTHING;
