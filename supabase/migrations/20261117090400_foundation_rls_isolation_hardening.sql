-- M01.4: Harden identity isolation and document lead-table deny posture for affiliates.
-- Adds explicit revoke of table privileges from anon and tightens grants.

REVOKE ALL ON TABLE public.profiles FROM anon;
REVOKE ALL ON TABLE public.affiliate_companies FROM anon;
REVOKE ALL ON TABLE public.admin_audit_logs FROM anon;

GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT ON TABLE public.affiliate_companies TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.affiliate_companies TO authenticated;
GRANT SELECT ON TABLE public.admin_audit_logs TO authenticated;

-- Placeholder projection table to enforce ADR-002 early: affiliates have zero lead access.
CREATE TABLE IF NOT EXISTS public.lead_projections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_lead_id text NOT NULL,
  source_integration_id uuid,
  affiliate_id uuid REFERENCES public.affiliate_companies (id) ON DELETE SET NULL,
  campaign_external_id text,
  status text,
  payout numeric(12, 2),
  currency text,
  dynamic_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS lead_projections_source_external_uidx
  ON public.lead_projections (source_integration_id, external_lead_id);

CREATE INDEX IF NOT EXISTS lead_projections_affiliate_id_idx
  ON public.lead_projections (affiliate_id);

DROP TRIGGER IF EXISTS trg_lead_projections_set_updated_at ON public.lead_projections;
CREATE TRIGGER trg_lead_projections_set_updated_at
  BEFORE UPDATE ON public.lead_projections
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.lead_projections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_projections FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.lead_projections FROM anon;
REVOKE ALL ON TABLE public.lead_projections FROM authenticated;
GRANT SELECT ON TABLE public.lead_projections TO authenticated;

-- Admin-only read. No affiliate SELECT policy on purpose (ADR-002).
DROP POLICY IF EXISTS lead_projections_admin_select ON public.lead_projections;
CREATE POLICY lead_projections_admin_select
  ON public.lead_projections
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

COMMENT ON TABLE public.lead_projections IS
  'Canonical lead projection stub (M01.4). Affiliates must never read rows or dynamic_fields; full sync lands in M03/M09.';
