-- M02.1 Affiliate administration: admin-only notes, audit insert for admins, invite metadata.
-- Rollback:
--   DROP POLICY admin_audit_logs_admin_insert ON public.admin_audit_logs;
--   REVOKE INSERT ON TABLE public.admin_audit_logs FROM authenticated;
--   DROP TABLE public.affiliate_admin_notes;
--   ALTER TABLE public.affiliate_companies DROP COLUMN IF EXISTS primary_contact_name;

ALTER TABLE public.affiliate_companies
  ADD COLUMN IF NOT EXISTS primary_contact_name text;

COMMENT ON COLUMN public.affiliate_companies.primary_contact_name IS
  'Optional primary contact display name for the affiliate organization (admin-managed).';

-- Internal notes are admin-only (column-level isolation via separate table; ADR privacy).
CREATE TABLE IF NOT EXISTS public.affiliate_admin_notes (
  affiliate_id uuid PRIMARY KEY REFERENCES public.affiliate_companies (id) ON DELETE CASCADE,
  notes text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT affiliate_admin_notes_length CHECK (char_length(notes) <= 10000)
);

DROP TRIGGER IF EXISTS trg_affiliate_admin_notes_set_updated_at ON public.affiliate_admin_notes;
CREATE TRIGGER trg_affiliate_admin_notes_set_updated_at
  BEFORE UPDATE ON public.affiliate_admin_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.affiliate_admin_notes IS
  'Admin-only internal notes for affiliates; never exposed to affiliate clients.';

ALTER TABLE public.affiliate_admin_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_admin_notes FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.affiliate_admin_notes FROM anon;
REVOKE ALL ON TABLE public.affiliate_admin_notes FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.affiliate_admin_notes TO authenticated;

DROP POLICY IF EXISTS affiliate_admin_notes_admin_all ON public.affiliate_admin_notes;
CREATE POLICY affiliate_admin_notes_admin_all
  ON public.affiliate_admin_notes
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Allow authenticated admins to append their own audit rows (fixes M01 settings path + M02).
GRANT INSERT ON TABLE public.admin_audit_logs TO authenticated;

DROP POLICY IF EXISTS admin_audit_logs_admin_insert ON public.admin_audit_logs;
CREATE POLICY admin_audit_logs_admin_insert
  ON public.admin_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin() AND actor_id = auth.uid());
