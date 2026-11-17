-- M01.2 foundation: affiliate companies + profiles (auth.users linkage)
-- Rollback: DROP TABLE public.profiles; DROP TABLE public.affiliate_companies;

CREATE TABLE IF NOT EXISTS public.affiliate_companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  legal_name text,
  company_email text,
  company_address text,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'inactive')),
  external_affiliate_id text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT affiliate_companies_name_not_blank CHECK (length(trim(name)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS affiliate_companies_external_affiliate_id_uidx
  ON public.affiliate_companies (external_affiliate_id)
  WHERE external_affiliate_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS affiliate_companies_status_idx
  ON public.affiliate_companies (status);

DROP TRIGGER IF EXISTS trg_affiliate_companies_set_updated_at ON public.affiliate_companies;
CREATE TRIGGER trg_affiliate_companies_set_updated_at
  BEFORE UPDATE ON public.affiliate_companies
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.affiliate_companies IS 'Affiliate organizations; affiliates only see their own company row.';

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'affiliate',
  affiliate_id uuid REFERENCES public.affiliate_companies (id) ON DELETE SET NULL,
  display_name text,
  email text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT profiles_affiliate_role_requires_company CHECK (
    role <> 'affiliate'::public.app_role OR affiliate_id IS NOT NULL
  ),
  CONSTRAINT profiles_admin_has_no_affiliate CHECK (
    role = 'affiliate'::public.app_role OR affiliate_id IS NULL
  )
);

CREATE INDEX IF NOT EXISTS profiles_role_idx ON public.profiles (role);
CREATE INDEX IF NOT EXISTS profiles_affiliate_id_idx ON public.profiles (affiliate_id);

DROP TRIGGER IF EXISTS trg_profiles_set_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.profiles IS 'Application profile bound 1:1 to auth.users; role is server-managed.';
COMMENT ON COLUMN public.profiles.role IS 'Never accept role changes from untrusted clients; enforce via admin APIs + RLS.';
