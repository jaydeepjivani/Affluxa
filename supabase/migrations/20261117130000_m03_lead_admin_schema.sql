-- M03.1 Canonical lead projection extensions for admin UX (builds on M09 leads).
-- Rollback:
--   DROP VIEW IF EXISTS public.lead_projections_canonical;
--   DROP TABLE IF EXISTS public.lead_filter_logs;
--   DROP INDEX IF EXISTS leads_region_idx;
--   DROP INDEX IF EXISTS leads_external_lead_id_idx;
--   DROP INDEX IF EXISTS leads_source_occurred_at_idx;
--   DROP INDEX IF EXISTS leads_fields_gin_idx;

-- Admin search / filter indexes on canonical leads projection.
CREATE INDEX IF NOT EXISTS leads_external_lead_id_idx
  ON public.leads (external_lead_id);

CREATE INDEX IF NOT EXISTS leads_region_idx
  ON public.leads (region);

CREATE INDEX IF NOT EXISTS leads_country_idx
  ON public.leads (country);

CREATE INDEX IF NOT EXISTS leads_source_occurred_at_idx
  ON public.leads (source_occurred_at DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS leads_fields_gin_idx
  ON public.leads USING gin (fields);

CREATE INDEX IF NOT EXISTS leads_tracking_gin_idx
  ON public.leads USING gin (tracking);

-- Immutable filter-reason history (admin lead detail).
CREATE TABLE IF NOT EXISTS public.lead_filter_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads (id) ON DELETE CASCADE,
  integration_id uuid NOT NULL REFERENCES public.integrations (id) ON DELETE CASCADE,
  event_id text NOT NULL,
  filter_reason text NOT NULL,
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT lead_filter_logs_event_unique UNIQUE (integration_id, event_id),
  CONSTRAINT lead_filter_logs_reason_not_blank CHECK (length(trim(filter_reason)) > 0)
);

CREATE INDEX IF NOT EXISTS lead_filter_logs_lead_id_idx
  ON public.lead_filter_logs (lead_id, occurred_at DESC);

COMMENT ON TABLE public.lead_filter_logs IS
  'Immutable filter reasons for synchronized leads (M03.1/M03.4). Affiliates must never SELECT.';

ALTER TABLE public.lead_filter_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_filter_logs FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.lead_filter_logs FROM anon, authenticated;
GRANT SELECT ON TABLE public.lead_filter_logs TO authenticated;

DROP POLICY IF EXISTS lead_filter_logs_admin_select ON public.lead_filter_logs;
CREATE POLICY lead_filter_logs_admin_select
  ON public.lead_filter_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- Compatibility view: M01.4 stub name points at canonical M09/M03 leads.
-- Keeps ADR-002 deny posture documentation stable for older references.
CREATE OR REPLACE VIEW public.lead_projections_canonical AS
SELECT
  id,
  external_lead_id,
  integration_id AS source_integration_id,
  affiliate_id,
  campaign_external_id,
  status,
  payout,
  currency,
  fields AS dynamic_fields,
  created_at,
  updated_at
FROM public.leads;

COMMENT ON VIEW public.lead_projections_canonical IS
  'M03.1 compatibility projection over public.leads. Prefer querying leads directly. Affiliates have no SELECT.';

-- Views do not inherit table RLS; deny direct client access explicitly.
REVOKE ALL ON TABLE public.lead_projections_canonical FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.lead_projections IS
  'Legacy M01.4 stub. Canonical synchronized leads live in public.leads (M09/M03). Do not write new code against this stub.';
