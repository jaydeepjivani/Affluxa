-- M02.4 Affiliate-campaign assignment with affiliate-scoped payout overrides and audit-friendly RLS.
-- Rollback: DROP POLICY ...; DROP TABLE public.affiliate_campaigns;

CREATE TABLE IF NOT EXISTS public.affiliate_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id uuid NOT NULL REFERENCES public.affiliate_companies (id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.campaigns (id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive')),
  payout_amount numeric(12, 2),
  payout_currency text
    CHECK (payout_currency IS NULL OR payout_currency ~ '^[A-Z]{3}$'),
  payout_model text
    CHECK (payout_model IS NULL OR payout_model IN ('CPL', 'CPA', 'RevShare', 'fixed')),
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  activated_at timestamptz,
  deactivated_at timestamptz,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT affiliate_campaigns_unique_pair UNIQUE (affiliate_id, campaign_id),
  CONSTRAINT affiliate_campaigns_notes_length CHECK (char_length(notes) <= 2000),
  CONSTRAINT affiliate_campaigns_payout_nonneg CHECK (
    payout_amount IS NULL OR payout_amount >= 0
  )
);

CREATE INDEX IF NOT EXISTS affiliate_campaigns_affiliate_id_idx
  ON public.affiliate_campaigns (affiliate_id);
CREATE INDEX IF NOT EXISTS affiliate_campaigns_campaign_id_idx
  ON public.affiliate_campaigns (campaign_id);
CREATE INDEX IF NOT EXISTS affiliate_campaigns_status_idx
  ON public.affiliate_campaigns (status);

DROP TRIGGER IF EXISTS trg_affiliate_campaigns_set_updated_at ON public.affiliate_campaigns;
CREATE TRIGGER trg_affiliate_campaigns_set_updated_at
  BEFORE UPDATE ON public.affiliate_campaigns
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.affiliate_campaigns IS
  'Affiliate assignments to campaigns; affiliates may read only their own active rows.';

ALTER TABLE public.affiliate_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_campaigns FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.affiliate_campaigns FROM anon;
REVOKE ALL ON TABLE public.affiliate_campaigns FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.affiliate_campaigns TO authenticated;

DROP POLICY IF EXISTS affiliate_campaigns_admin_all ON public.affiliate_campaigns;
CREATE POLICY affiliate_campaigns_admin_all
  ON public.affiliate_campaigns
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Affiliates see only their own active assignments (no inactive history via client).
DROP POLICY IF EXISTS affiliate_campaigns_affiliate_select_active ON public.affiliate_campaigns;
CREATE POLICY affiliate_campaigns_affiliate_select_active
  ON public.affiliate_campaigns
  FOR SELECT
  TO authenticated
  USING (
    affiliate_id = public.current_affiliate_id()
    AND status = 'active'
  );

-- Assigned campaign metadata readable by affiliates with an active assignment.
DROP POLICY IF EXISTS campaigns_affiliate_select_assigned ON public.campaigns;
CREATE POLICY campaigns_affiliate_select_assigned
  ON public.campaigns
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.affiliate_campaigns ac
      WHERE ac.campaign_id = campaigns.id
        AND ac.affiliate_id = public.current_affiliate_id()
        AND ac.status = 'active'
    )
  );
