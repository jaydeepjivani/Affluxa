-- M01.2 foundation: enable RLS with secure default deny; baseline policies for identity tables.
-- Full cross-affiliate isolation suite is completed in M01.4; these policies establish least privilege early.
-- Rollback: DROP POLICY ...; ALTER TABLE ... DISABLE ROW LEVEL SECURITY;

ALTER TABLE public.affiliate_companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.affiliate_companies FORCE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs FORCE ROW LEVEL SECURITY;

-- Profiles: users can read themselves; admins can read all; no direct client inserts/role escalation.
DROP POLICY IF EXISTS profiles_select_self_or_admin ON public.profiles;
CREATE POLICY profiles_select_self_or_admin
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS profiles_update_self_non_privileged ON public.profiles;
CREATE POLICY profiles_update_self_non_privileged
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (
    public.is_admin()
    OR (
      id = auth.uid()
      AND role = public.current_profile_role()
      AND affiliate_id IS NOT DISTINCT FROM public.current_affiliate_id()
      AND is_active = public.current_profile_is_active()
    )
  );

-- No INSERT/DELETE policies for authenticated on profiles: provisioning is server/service-role only.

-- Affiliate companies: affiliates see own company; admins see all.
DROP POLICY IF EXISTS affiliate_companies_select_own_or_admin ON public.affiliate_companies;
CREATE POLICY affiliate_companies_select_own_or_admin
  ON public.affiliate_companies
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR id = public.current_affiliate_id()
  );

DROP POLICY IF EXISTS affiliate_companies_admin_write ON public.affiliate_companies;
CREATE POLICY affiliate_companies_admin_write
  ON public.affiliate_companies
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Audit logs: admin read; inserts via service role / security definer paths only (no authenticated insert policy).
DROP POLICY IF EXISTS admin_audit_logs_admin_select ON public.admin_audit_logs;
CREATE POLICY admin_audit_logs_admin_select
  ON public.admin_audit_logs
  FOR SELECT
  TO authenticated
  USING (public.is_admin());
