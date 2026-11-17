-- M05 Affiliate Portal: own-row RLS for links/postbacks, aggregate RPC,
-- notification preference stub (M06), invoice period stub (M07).
-- Rollback:
--   DROP FUNCTION IF EXISTS public.affiliate_dashboard_aggregates(text, text);
--   DROP TABLE IF EXISTS public.affiliate_invoice_documents;
--   DROP TABLE IF EXISTS public.affiliate_invoices;
--   DROP TABLE IF EXISTS public.affiliate_notification_settings;
--   DROP POLICY IF EXISTS tracking_link_generations_affiliate_select ON public.tracking_link_generations;
--   DROP POLICY IF EXISTS tracking_link_generations_affiliate_insert ON public.tracking_link_generations;
--   DROP POLICY IF EXISTS postback_configs_affiliate_select ON public.postback_configs;
--   DROP POLICY IF EXISTS postback_configs_affiliate_insert ON public.postback_configs;
--   DROP POLICY IF EXISTS postback_configs_affiliate_update ON public.postback_configs;
--   DROP POLICY IF EXISTS postback_logs_affiliate_select ON public.postback_logs;
--   DROP POLICY IF EXISTS rotator_campaigns_affiliate_select ON public.rotator_campaigns;
--   DROP POLICY IF EXISTS rotators_affiliate_assigned_select ON public.rotators;

-- ---------------------------------------------------------------------------
-- Tracking link generations: affiliate SELECT/INSERT own rows only
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS tracking_link_generations_affiliate_select ON public.tracking_link_generations;
CREATE POLICY tracking_link_generations_affiliate_select
  ON public.tracking_link_generations
  FOR SELECT TO authenticated
  USING (
    public.current_profile_is_active()
    AND public.current_affiliate_id() IS NOT NULL
    AND affiliate_id = public.current_affiliate_id()
  );

DROP POLICY IF EXISTS tracking_link_generations_affiliate_insert ON public.tracking_link_generations;
CREATE POLICY tracking_link_generations_affiliate_insert
  ON public.tracking_link_generations
  FOR INSERT TO authenticated
  WITH CHECK (
    public.current_profile_is_active()
    AND public.current_affiliate_id() IS NOT NULL
    AND affiliate_id = public.current_affiliate_id()
    AND created_by = auth.uid()
  );

-- ---------------------------------------------------------------------------
-- Postbacks: affiliate can manage own configs; read own logs (ADR-028)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS postback_configs_affiliate_select ON public.postback_configs;
CREATE POLICY postback_configs_affiliate_select
  ON public.postback_configs
  FOR SELECT TO authenticated
  USING (
    public.current_profile_is_active()
    AND public.current_affiliate_id() IS NOT NULL
    AND affiliate_id = public.current_affiliate_id()
  );

DROP POLICY IF EXISTS postback_configs_affiliate_insert ON public.postback_configs;
CREATE POLICY postback_configs_affiliate_insert
  ON public.postback_configs
  FOR INSERT TO authenticated
  WITH CHECK (
    public.current_profile_is_active()
    AND public.current_affiliate_id() IS NOT NULL
    AND affiliate_id = public.current_affiliate_id()
  );

DROP POLICY IF EXISTS postback_configs_affiliate_update ON public.postback_configs;
CREATE POLICY postback_configs_affiliate_update
  ON public.postback_configs
  FOR UPDATE TO authenticated
  USING (
    public.current_profile_is_active()
    AND public.current_affiliate_id() IS NOT NULL
    AND affiliate_id = public.current_affiliate_id()
  )
  WITH CHECK (
    public.current_profile_is_active()
    AND public.current_affiliate_id() IS NOT NULL
    AND affiliate_id = public.current_affiliate_id()
  );

DROP POLICY IF EXISTS postback_logs_affiliate_select ON public.postback_logs;
CREATE POLICY postback_logs_affiliate_select
  ON public.postback_logs
  FOR SELECT TO authenticated
  USING (
    public.current_profile_is_active()
    AND public.current_affiliate_id() IS NOT NULL
    AND affiliate_id = public.current_affiliate_id()
  );

-- ---------------------------------------------------------------------------
-- Rotator public metadata for assigned campaigns (no admin config columns exposed via API)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS rotator_campaigns_affiliate_select ON public.rotator_campaigns;
CREATE POLICY rotator_campaigns_affiliate_select
  ON public.rotator_campaigns
  FOR SELECT TO authenticated
  USING (
    public.current_profile_is_active()
    AND public.current_affiliate_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.affiliate_campaigns ac
      WHERE ac.campaign_id = rotator_campaigns.campaign_id
        AND ac.affiliate_id = public.current_affiliate_id()
        AND ac.status = 'active'
    )
  );

DROP POLICY IF EXISTS rotators_affiliate_assigned_select ON public.rotators;
CREATE POLICY rotators_affiliate_assigned_select
  ON public.rotators
  FOR SELECT TO authenticated
  USING (
    public.current_profile_is_active()
    AND public.current_affiliate_id() IS NOT NULL
    AND status = 'active'
    AND EXISTS (
      SELECT 1
      FROM public.rotator_campaigns rc
      JOIN public.affiliate_campaigns ac
        ON ac.campaign_id = rc.campaign_id
      WHERE rc.rotator_id = rotators.id
        AND ac.affiliate_id = public.current_affiliate_id()
        AND ac.status = 'active'
    )
  );

-- ---------------------------------------------------------------------------
-- Aggregate-only dashboard RPC (SECURITY DEFINER; never returns lead fields)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.affiliate_dashboard_aggregates(
  p_period text DEFAULT 'daily',
  p_timezone text DEFAULT 'UTC'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_affiliate_id uuid := public.current_affiliate_id();
  v_start timestamptz;
  v_end timestamptz;
  v_result jsonb;
BEGIN
  IF v_affiliate_id IS NULL OR NOT public.current_profile_is_active() THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;

  IF p_period NOT IN ('daily', 'weekly', 'monthly', 'all_time') THEN
    RAISE EXCEPTION 'invalid period' USING ERRCODE = '22023';
  END IF;

  IF p_period = 'all_time' THEN
    v_start := NULL;
    v_end := NULL;
  ELSIF p_period = 'daily' THEN
    v_start := date_trunc('day', timezone(p_timezone, now())) AT TIME ZONE p_timezone;
    v_end := v_start + interval '1 day';
  ELSIF p_period = 'weekly' THEN
    v_start := date_trunc('week', timezone(p_timezone, now())) AT TIME ZONE p_timezone;
    v_end := v_start + interval '7 days';
  ELSE
    v_start := date_trunc('month', timezone(p_timezone, now())) AT TIME ZONE p_timezone;
    v_end := (v_start + interval '1 month');
  END IF;

  WITH scoped AS (
    SELECT
      l.status,
      COALESCE(l.payout, 0)::numeric AS payout,
      COALESCE(l.currency, 'USD') AS currency,
      COALESCE(l.campaign_id::text, 'unknown') AS campaign_key,
      COALESCE(l.tracking->>'landing_page_id', 'unknown') AS landing_key,
      COALESCE(
        NULLIF(l.tracking->>'subid', ''),
        NULLIF(l.tracking->>'subid1', ''),
        'direct'
      ) AS sub_key
    FROM public.leads l
    WHERE l.affiliate_id = v_affiliate_id
      AND (
        v_start IS NULL
        OR COALESCE(l.source_occurred_at, l.accepted_at, l.sold_at, l.created_at) >= v_start
      )
      AND (
        v_end IS NULL
        OR COALESCE(l.source_occurred_at, l.accepted_at, l.sold_at, l.created_at) < v_end
      )
  ),
  totals AS (
    SELECT
      count(*)::int AS sent,
      count(*) FILTER (WHERE status IN ('accepted', 'sold'))::int AS accepted,
      count(*) FILTER (WHERE status = 'sold')::int AS sold,
      count(*) FILTER (WHERE status IN ('filtered', 'rejected'))::int AS filtered,
      COALESCE(sum(payout) FILTER (WHERE status = 'sold'), 0)::numeric AS payout,
      COALESCE(max(currency), 'USD') AS currency
    FROM scoped
  )
  SELECT jsonb_build_object(
    'affiliate_id', v_affiliate_id,
    'period', p_period,
    'timezone', p_timezone,
    'period_start', v_start,
    'period_end', v_end,
    'sent', t.sent,
    'accepted', t.accepted,
    'sold', t.sold,
    'filtered', t.filtered,
    'payout', t.payout,
    'currency', t.currency,
    'sell_rate', CASE WHEN t.accepted > 0 THEN (t.sold::numeric / t.accepted::numeric) ELSE NULL END,
    'by_campaign', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'key', campaign_key,
        'label', campaign_key,
        'sent', cnt,
        'accepted', accepted_cnt,
        'sold', sold_cnt,
        'filtered', filtered_cnt,
        'payout', payout_sum
      ) ORDER BY cnt DESC)
      FROM (
        SELECT
          campaign_key,
          count(*)::int AS cnt,
          count(*) FILTER (WHERE status IN ('accepted', 'sold'))::int AS accepted_cnt,
          count(*) FILTER (WHERE status = 'sold')::int AS sold_cnt,
          count(*) FILTER (WHERE status IN ('filtered', 'rejected'))::int AS filtered_cnt,
          COALESCE(sum(payout) FILTER (WHERE status = 'sold'), 0)::numeric AS payout_sum
        FROM scoped
        GROUP BY campaign_key
      ) c
    ), '[]'::jsonb),
    'by_landing_page', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'key', landing_key,
        'label', landing_key,
        'sent', cnt,
        'accepted', accepted_cnt,
        'sold', sold_cnt,
        'filtered', filtered_cnt,
        'payout', payout_sum
      ) ORDER BY cnt DESC)
      FROM (
        SELECT
          landing_key,
          count(*)::int AS cnt,
          count(*) FILTER (WHERE status IN ('accepted', 'sold'))::int AS accepted_cnt,
          count(*) FILTER (WHERE status = 'sold')::int AS sold_cnt,
          count(*) FILTER (WHERE status IN ('filtered', 'rejected'))::int AS filtered_cnt,
          COALESCE(sum(payout) FILTER (WHERE status = 'sold'), 0)::numeric AS payout_sum
        FROM scoped
        GROUP BY landing_key
      ) lp
    ), '[]'::jsonb),
    'by_sub_source', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'key', sub_key,
        'label', sub_key,
        'sent', cnt,
        'accepted', accepted_cnt,
        'sold', sold_cnt,
        'filtered', filtered_cnt,
        'payout', payout_sum
      ) ORDER BY cnt DESC)
      FROM (
        SELECT
          sub_key,
          count(*)::int AS cnt,
          count(*) FILTER (WHERE status IN ('accepted', 'sold'))::int AS accepted_cnt,
          count(*) FILTER (WHERE status = 'sold')::int AS sold_cnt,
          count(*) FILTER (WHERE status IN ('filtered', 'rejected'))::int AS filtered_cnt,
          COALESCE(sum(payout) FILTER (WHERE status = 'sold'), 0)::numeric AS payout_sum
        FROM scoped
        GROUP BY sub_key
      ) s
    ), '[]'::jsonb)
  )
  INTO v_result
  FROM totals t;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.affiliate_dashboard_aggregates(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.affiliate_dashboard_aggregates(text, text) TO authenticated;

COMMENT ON FUNCTION public.affiliate_dashboard_aggregates(text, text) IS
  'M05.2 aggregate-only affiliate dashboard metrics. Uses session affiliate_id; never returns lead fields/PII.';

-- ---------------------------------------------------------------------------
-- M05.5 notification preference stub (M06 extends verification/provider)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.affiliate_notification_settings (
  affiliate_id uuid PRIMARY KEY REFERENCES public.affiliate_companies (id) ON DELETE CASCADE,
  whatsapp_enabled boolean NOT NULL DEFAULT false,
  whatsapp_number text,
  verification_status text NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified')),
  admin_suspended boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT affiliate_notification_settings_number_e164 CHECK (
    whatsapp_number IS NULL OR whatsapp_number ~ '^\+[1-9][0-9]{6,14}$'
  )
);

DROP TRIGGER IF EXISTS trg_affiliate_notification_settings_set_updated_at
  ON public.affiliate_notification_settings;
CREATE TRIGGER trg_affiliate_notification_settings_set_updated_at
  BEFORE UPDATE ON public.affiliate_notification_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.affiliate_notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_notification_settings FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.affiliate_notification_settings FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.affiliate_notification_settings TO authenticated;

DROP POLICY IF EXISTS affiliate_notification_settings_admin_all
  ON public.affiliate_notification_settings;
CREATE POLICY affiliate_notification_settings_admin_all
  ON public.affiliate_notification_settings
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS affiliate_notification_settings_affiliate_select
  ON public.affiliate_notification_settings;
CREATE POLICY affiliate_notification_settings_affiliate_select
  ON public.affiliate_notification_settings
  FOR SELECT TO authenticated
  USING (
    public.current_profile_is_active()
    AND affiliate_id = public.current_affiliate_id()
  );

DROP POLICY IF EXISTS affiliate_notification_settings_affiliate_insert
  ON public.affiliate_notification_settings;
CREATE POLICY affiliate_notification_settings_affiliate_insert
  ON public.affiliate_notification_settings
  FOR INSERT TO authenticated
  WITH CHECK (
    public.current_profile_is_active()
    AND affiliate_id = public.current_affiliate_id()
    AND admin_suspended = false
  );

DROP POLICY IF EXISTS affiliate_notification_settings_affiliate_update
  ON public.affiliate_notification_settings;
CREATE POLICY affiliate_notification_settings_affiliate_update
  ON public.affiliate_notification_settings
  FOR UPDATE TO authenticated
  USING (
    public.current_profile_is_active()
    AND affiliate_id = public.current_affiliate_id()
  )
  WITH CHECK (
    public.current_profile_is_active()
    AND affiliate_id = public.current_affiliate_id()
  );

CREATE OR REPLACE FUNCTION public.preserve_notification_admin_suspended()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    NEW.admin_suspended := OLD.admin_suspended;
    -- Affiliates also cannot self-verify; M06 owns verification transitions.
    NEW.verification_status := OLD.verification_status;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_preserve_notification_admin_suspended
  ON public.affiliate_notification_settings;
CREATE TRIGGER trg_preserve_notification_admin_suspended
  BEFORE UPDATE ON public.affiliate_notification_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.preserve_notification_admin_suspended();

COMMENT ON TABLE public.affiliate_notification_settings IS
  'M05.5 affiliate WhatsApp preference stub; M06 owns verification + GREEN-API delivery. Admin suspension overrides opt-in.';

-- ---------------------------------------------------------------------------
-- M05.6 invoice stubs (M07 owns generation/approval/payment ledger)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.affiliate_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id uuid NOT NULL REFERENCES public.affiliate_companies (id) ON DELETE CASCADE,
  period_start date NOT NULL,
  period_end date NOT NULL,
  currency text NOT NULL DEFAULT 'USD',
  amount numeric(18, 4) NOT NULL DEFAULT 0,
  approved_amount numeric(18, 4),
  invoice_status text NOT NULL DEFAULT 'awaiting_upload'
    CHECK (invoice_status IN (
      'draft', 'awaiting_upload', 'uploaded', 'under_review',
      'approved', 'rejected', 'paid'
    )),
  payment_status text
    CHECK (payment_status IS NULL OR payment_status IN (
      'pending', 'processing', 'paid', 'failed'
    )),
  payment_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT affiliate_invoices_period_valid CHECK (period_end >= period_start),
  CONSTRAINT affiliate_invoices_period_unique UNIQUE (affiliate_id, period_start, period_end)
);

CREATE TABLE IF NOT EXISTS public.affiliate_invoice_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.affiliate_invoices (id) ON DELETE CASCADE,
  affiliate_id uuid NOT NULL REFERENCES public.affiliate_companies (id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  filename text NOT NULL,
  content_type text NOT NULL,
  byte_size integer NOT NULL CHECK (byte_size > 0 AND byte_size <= 10485760),
  uploaded_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT affiliate_invoice_documents_filename_basename CHECK (
    position('/' in filename) = 0 AND position('\' in filename) = 0
  )
);

DROP TRIGGER IF EXISTS trg_affiliate_invoices_set_updated_at ON public.affiliate_invoices;
CREATE TRIGGER trg_affiliate_invoices_set_updated_at
  BEFORE UPDATE ON public.affiliate_invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.affiliate_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_invoices FORCE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_invoice_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_invoice_documents FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.affiliate_invoices FROM anon, authenticated;
REVOKE ALL ON TABLE public.affiliate_invoice_documents FROM anon, authenticated;
GRANT SELECT ON TABLE public.affiliate_invoices TO authenticated;
GRANT SELECT, INSERT ON TABLE public.affiliate_invoice_documents TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.affiliate_invoices TO authenticated;

DROP POLICY IF EXISTS affiliate_invoices_admin_all ON public.affiliate_invoices;
CREATE POLICY affiliate_invoices_admin_all
  ON public.affiliate_invoices
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS affiliate_invoices_affiliate_select ON public.affiliate_invoices;
CREATE POLICY affiliate_invoices_affiliate_select
  ON public.affiliate_invoices
  FOR SELECT TO authenticated
  USING (
    public.current_profile_is_active()
    AND affiliate_id = public.current_affiliate_id()
  );

DROP POLICY IF EXISTS affiliate_invoice_documents_admin_all
  ON public.affiliate_invoice_documents;
CREATE POLICY affiliate_invoice_documents_admin_all
  ON public.affiliate_invoice_documents
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS affiliate_invoice_documents_affiliate_select
  ON public.affiliate_invoice_documents;
CREATE POLICY affiliate_invoice_documents_affiliate_select
  ON public.affiliate_invoice_documents
  FOR SELECT TO authenticated
  USING (
    public.current_profile_is_active()
    AND affiliate_id = public.current_affiliate_id()
  );

DROP POLICY IF EXISTS affiliate_invoice_documents_affiliate_insert
  ON public.affiliate_invoice_documents;
CREATE POLICY affiliate_invoice_documents_affiliate_insert
  ON public.affiliate_invoice_documents
  FOR INSERT TO authenticated
  WITH CHECK (
    public.current_profile_is_active()
    AND affiliate_id = public.current_affiliate_id()
    AND uploaded_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.affiliate_invoices i
      WHERE i.id = invoice_id
        AND i.affiliate_id = public.current_affiliate_id()
    )
  );

COMMENT ON TABLE public.affiliate_invoices IS
  'M05.6/M07 invoice periods. Affiliates read own rows only; generation/approval in M07.';
COMMENT ON TABLE public.affiliate_invoice_documents IS
  'Private invoice uploads; owner/admin access only. Storage paths are server-assigned.';
