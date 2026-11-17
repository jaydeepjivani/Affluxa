-- M02.5 Campaign parameter / macro mapping profiles.
-- Rollback: DROP POLICY ...; DROP TABLE campaign_parameter_mappings; DROP TABLE campaign_parameter_profiles;

CREATE TABLE IF NOT EXISTS public.campaign_parameter_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns (id) ON DELETE CASCADE,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'archived')),
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT campaign_parameter_profiles_name_not_blank CHECK (length(trim(name)) > 0),
  CONSTRAINT campaign_parameter_profiles_name_length CHECK (char_length(name) <= 120),
  CONSTRAINT campaign_parameter_profiles_unique_name UNIQUE (campaign_id, name)
);

CREATE INDEX IF NOT EXISTS campaign_parameter_profiles_campaign_id_idx
  ON public.campaign_parameter_profiles (campaign_id);

DROP TRIGGER IF EXISTS trg_campaign_parameter_profiles_set_updated_at ON public.campaign_parameter_profiles;
CREATE TRIGGER trg_campaign_parameter_profiles_set_updated_at
  BEFORE UPDATE ON public.campaign_parameter_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.campaign_parameter_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.campaign_parameter_profiles (id) ON DELETE CASCADE,
  landing_page_id uuid REFERENCES public.landing_pages (id) ON DELETE CASCADE,
  source_key text NOT NULL,
  destination_param text NOT NULL,
  macro_template text,
  is_required boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT campaign_parameter_mappings_source_not_blank CHECK (length(trim(source_key)) > 0),
  CONSTRAINT campaign_parameter_mappings_dest_not_blank CHECK (length(trim(destination_param)) > 0),
  CONSTRAINT campaign_parameter_mappings_source_length CHECK (char_length(source_key) <= 64),
  CONSTRAINT campaign_parameter_mappings_dest_length CHECK (char_length(destination_param) <= 64),
  CONSTRAINT campaign_parameter_mappings_unique_dest UNIQUE (profile_id, landing_page_id, destination_param)
);

CREATE INDEX IF NOT EXISTS campaign_parameter_mappings_profile_id_idx
  ON public.campaign_parameter_mappings (profile_id);

DROP TRIGGER IF EXISTS trg_campaign_parameter_mappings_set_updated_at ON public.campaign_parameter_mappings;
CREATE TRIGGER trg_campaign_parameter_mappings_set_updated_at
  BEFORE UPDATE ON public.campaign_parameter_mappings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.campaign_parameter_profiles IS
  'Named parameter/macro mapping profiles per campaign (M02.5).';
COMMENT ON TABLE public.campaign_parameter_mappings IS
  'Source→destination parameter mappings; reserved/internal keys blocked in app validation.';

ALTER TABLE public.campaign_parameter_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_parameter_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_parameter_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_parameter_mappings FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.campaign_parameter_profiles FROM anon, authenticated;
REVOKE ALL ON TABLE public.campaign_parameter_mappings FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.campaign_parameter_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.campaign_parameter_mappings TO authenticated;

DROP POLICY IF EXISTS campaign_parameter_profiles_admin_all ON public.campaign_parameter_profiles;
CREATE POLICY campaign_parameter_profiles_admin_all
  ON public.campaign_parameter_profiles
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS campaign_parameter_mappings_admin_all ON public.campaign_parameter_mappings;
CREATE POLICY campaign_parameter_mappings_admin_all
  ON public.campaign_parameter_mappings
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
