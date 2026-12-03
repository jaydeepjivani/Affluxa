-- Per-employee module grants, company name, and staff access to admin tables.
-- Rollback: DROP TABLE public.profile_permissions; drop company_name;
-- restore previous is_admin() and profiles_update_self_non_privileged from 20261117090300.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS company_name text;

COMMENT ON COLUMN public.profiles.company_name IS 'Operator company for admin and employee profiles. Not an affiliate company.';

CREATE TABLE IF NOT EXISTS public.profile_permissions (
  profile_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  permission text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (profile_id, permission),
  CONSTRAINT profile_permissions_not_blank CHECK (length(trim(permission)) > 0)
);

COMMENT ON TABLE public.profile_permissions IS 'Module grants for role=employee. admin and super_admin use the role catalog instead.';

ALTER TABLE public.profile_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_permissions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS profile_permissions_select_self_or_privileged ON public.profile_permissions;
CREATE POLICY profile_permissions_select_self_or_privileged
  ON public.profile_permissions
  FOR SELECT
  TO authenticated
  USING (
    profile_id = auth.uid()
    OR public.current_profile_role() IN ('admin'::public.app_role, 'super_admin'::public.app_role)
  );

-- No INSERT/UPDATE/DELETE for authenticated. Grants are written with the service role.

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role IN (
        'admin'::public.app_role,
        'super_admin'::public.app_role,
        'employee'::public.app_role
      )
      AND p.is_active = true
      AND p.deleted_at IS NULL
  );
$$;

-- Employees may edit their own non-privileged columns. They cannot change role,
-- status, or another person's profile. admin and super_admin keep full profile writes.
DROP POLICY IF EXISTS profiles_update_self_non_privileged ON public.profiles;
CREATE POLICY profiles_update_self_non_privileged
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (
    public.current_profile_role() IN ('admin'::public.app_role, 'super_admin'::public.app_role)
    OR (
      id = auth.uid()
      AND role = public.current_profile_role()
      AND affiliate_id IS NOT DISTINCT FROM public.current_affiliate_id()
      AND is_active = public.current_profile_is_active()
    )
  );
