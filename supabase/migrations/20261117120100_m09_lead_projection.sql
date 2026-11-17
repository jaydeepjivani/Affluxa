-- M09.5 Canonical lead projection (shared with M03).
-- Rollback: DROP TABLE lead_payout_history; DROP TABLE lead_status_history; DROP TABLE leads;

CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id uuid NOT NULL REFERENCES public.integrations (id) ON DELETE RESTRICT,
  external_lead_id text NOT NULL,
  campaign_external_id text,
  affiliate_external_id text,
  campaign_id uuid REFERENCES public.campaigns (id) ON DELETE SET NULL,
  affiliate_id uuid REFERENCES public.affiliate_companies (id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'created'
    CHECK (status IN ('created', 'accepted', 'filtered', 'sold', 'rejected', 'corrected')),
  region text,
  country text,
  payout numeric(12, 2),
  currency char(3),
  filter_reason text,
  tracking jsonb NOT NULL DEFAULT '{}'::jsonb,
  fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_occurred_at timestamptz,
  accepted_at timestamptz,
  sold_at timestamptz,
  last_event_id text,
  last_event_occurred_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT leads_external_identity_unique UNIQUE (integration_id, external_lead_id),
  CONSTRAINT leads_external_lead_id_not_blank CHECK (length(trim(external_lead_id)) > 0)
);

CREATE INDEX IF NOT EXISTS leads_status_idx ON public.leads (status);
CREATE INDEX IF NOT EXISTS leads_campaign_id_idx ON public.leads (campaign_id);
CREATE INDEX IF NOT EXISTS leads_affiliate_id_idx ON public.leads (affiliate_id);
CREATE INDEX IF NOT EXISTS leads_last_event_occurred_at_idx ON public.leads (last_event_occurred_at DESC);
CREATE INDEX IF NOT EXISTS leads_tracking_click_id_idx ON public.leads ((tracking->>'click_id'));

DROP TRIGGER IF EXISTS trg_leads_set_updated_at ON public.leads;
CREATE TRIGGER trg_leads_set_updated_at
  BEFORE UPDATE ON public.leads
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.leads IS
  'Synchronized lead projection from CI4 integration API. Affiliates must never SELECT.';
COMMENT ON COLUMN public.leads.fields IS
  'Dynamic campaign-specific JSONB fields; no per-campaign SQL columns.';

CREATE TABLE IF NOT EXISTS public.lead_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads (id) ON DELETE CASCADE,
  integration_id uuid NOT NULL REFERENCES public.integrations (id) ON DELETE CASCADE,
  event_id text NOT NULL,
  from_status text,
  to_status text NOT NULL
    CHECK (to_status IN ('created', 'accepted', 'filtered', 'sold', 'rejected', 'corrected')),
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT lead_status_history_event_unique UNIQUE (integration_id, event_id, to_status)
);

CREATE INDEX IF NOT EXISTS lead_status_history_lead_id_idx
  ON public.lead_status_history (lead_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS public.lead_payout_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads (id) ON DELETE CASCADE,
  integration_id uuid NOT NULL REFERENCES public.integrations (id) ON DELETE CASCADE,
  event_id text NOT NULL,
  payout numeric(12, 2) NOT NULL CHECK (payout >= 0),
  currency char(3),
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT lead_payout_history_event_unique UNIQUE (integration_id, event_id)
);

CREATE INDEX IF NOT EXISTS lead_payout_history_lead_id_idx
  ON public.lead_payout_history (lead_id, occurred_at DESC);

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads FORCE ROW LEVEL SECURITY;
ALTER TABLE public.lead_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_status_history FORCE ROW LEVEL SECURITY;
ALTER TABLE public.lead_payout_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_payout_history FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.leads FROM anon, authenticated;
REVOKE ALL ON TABLE public.lead_status_history FROM anon, authenticated;
REVOKE ALL ON TABLE public.lead_payout_history FROM anon, authenticated;

GRANT SELECT ON TABLE public.leads TO authenticated;
GRANT SELECT ON TABLE public.lead_status_history TO authenticated;
GRANT SELECT ON TABLE public.lead_payout_history TO authenticated;

DROP POLICY IF EXISTS leads_admin_select ON public.leads;
CREATE POLICY leads_admin_select
  ON public.leads
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS lead_status_history_admin_select ON public.lead_status_history;
CREATE POLICY lead_status_history_admin_select
  ON public.lead_status_history
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS lead_payout_history_admin_select ON public.lead_payout_history;
CREATE POLICY lead_payout_history_admin_select
  ON public.lead_payout_history
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- No affiliate INSERT/UPDATE/DELETE policies: writes are service-role only via integration API.
