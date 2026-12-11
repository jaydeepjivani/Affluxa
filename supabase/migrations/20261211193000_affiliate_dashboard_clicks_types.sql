-- Cast lead and click columns to the same types before they are combined.
-- currency is char(3); a text null on the click side makes the query fail
-- and the portal then cannot load totals.
-- Rollback: recreate affiliate_dashboard_aggregates(text, text, text) from
-- 20261211180000_affiliate_dashboard_clicks.sql.

CREATE OR REPLACE FUNCTION public.affiliate_dashboard_aggregates(
  p_period text DEFAULT 'daily',
  p_timezone text DEFAULT 'UTC',
  p_subid text DEFAULT 'subid2'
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
  v_subid text := CASE
    WHEN p_subid IN ('subid1', 'subid2', 'subid3') THEN p_subid
    ELSE 'subid2'
  END;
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
      COALESCE(
        NULLIF(public.portal_strip_landing_url(l.fields->>'lp_url'), ''),
        NULLIF(public.portal_strip_landing_url(pages.destination_url), ''),
        'unknown'
      ) AS landing_key,
      COALESCE(
        NULLIF(
          btrim(
            CASE v_subid
              WHEN 'subid1' THEN l.tracking->>'subid1'
              WHEN 'subid3' THEN l.tracking->>'subid3'
              ELSE l.tracking->>'subid2'
            END
          ),
          ''
        ),
        'direct'
      ) AS sub_key
    FROM public.leads l
    LEFT JOIN public.landing_pages pages
      ON pages.id = CASE
        WHEN l.tracking->>'landing_page_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN (l.tracking->>'landing_page_id')::uuid
        ELSE NULL
      END
    WHERE l.affiliate_id = v_affiliate_id
      AND l.deleted_at IS NULL
      AND (
        v_start IS NULL
        OR COALESCE(l.source_occurred_at, l.accepted_at, l.sold_at, l.created_at) >= v_start
      )
      AND (
        v_end IS NULL
        OR COALESCE(l.source_occurred_at, l.accepted_at, l.sold_at, l.created_at) < v_end
      )
  ),
  click_rows AS (
    SELECT
      COALESCE(c.campaign_id::text, 'unknown') AS campaign_key,
      COALESCE(
        NULLIF(public.portal_strip_landing_url(pages.destination_url), ''),
        'unknown'
      ) AS landing_key,
      COALESCE(
        NULLIF(
          btrim(
            CASE v_subid
              WHEN 'subid1' THEN c.subid1
              WHEN 'subid3' THEN c.subid3
              ELSE c.subid2
            END
          ),
          ''
        ),
        'direct'
      ) AS sub_key
    FROM public.rotator_clicks c
    LEFT JOIN public.landing_pages pages ON pages.id = c.landing_page_id
    WHERE c.affiliate_id = v_affiliate_id
      AND (
        v_start IS NULL
        OR c.created_at >= v_start
      )
      AND (
        v_end IS NULL
        OR c.created_at < v_end
      )
  ),
  activity AS (
    SELECT
      'lead'::text AS src,
      status::text AS status,
      payout::numeric AS payout,
      currency::text AS currency,
      campaign_key::text AS campaign_key,
      landing_key::text AS landing_key,
      sub_key::text AS sub_key
    FROM scoped
    UNION ALL
    SELECT
      'click'::text,
      NULL::text,
      0::numeric,
      NULL::text,
      campaign_key::text,
      landing_key::text,
      sub_key::text
    FROM click_rows
  ),
  totals AS (
    SELECT
      count(*) FILTER (WHERE src = 'click')::int AS clicks,
      count(*) FILTER (WHERE src = 'lead')::int AS sent,
      count(*) FILTER (WHERE src = 'lead' AND status IN ('accepted', 'sold'))::int AS accepted,
      count(*) FILTER (WHERE src = 'lead' AND status = 'sold')::int AS sold,
      count(*) FILTER (WHERE src = 'lead' AND status IN ('filtered', 'rejected'))::int AS filtered,
      COALESCE(sum(payout) FILTER (WHERE src = 'lead' AND status = 'sold'), 0)::numeric AS payout,
      COALESCE(max(currency) FILTER (WHERE src = 'lead'), 'USD') AS currency
    FROM activity
  )
  SELECT jsonb_build_object(
    'affiliate_id', v_affiliate_id,
    'period', p_period,
    'timezone', p_timezone,
    'period_start', v_start,
    'period_end', v_end,
    'clicks', t.clicks,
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
        'clicks', clicks,
        'sent', cnt,
        'accepted', accepted_cnt,
        'sold', sold_cnt,
        'filtered', filtered_cnt,
        'payout', payout_sum
      ) ORDER BY cnt DESC, clicks DESC)
      FROM (
        SELECT
          campaign_key,
          count(*) FILTER (WHERE src = 'click')::int AS clicks,
          count(*) FILTER (WHERE src = 'lead')::int AS cnt,
          count(*) FILTER (WHERE src = 'lead' AND status IN ('accepted', 'sold'))::int AS accepted_cnt,
          count(*) FILTER (WHERE src = 'lead' AND status = 'sold')::int AS sold_cnt,
          count(*) FILTER (WHERE src = 'lead' AND status IN ('filtered', 'rejected'))::int AS filtered_cnt,
          COALESCE(sum(payout) FILTER (WHERE src = 'lead' AND status = 'sold'), 0)::numeric AS payout_sum
        FROM activity
        GROUP BY campaign_key
      ) c
    ), '[]'::jsonb),
    'by_landing_page', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'key', landing_key,
        'label', landing_key,
        'clicks', clicks,
        'sent', cnt,
        'accepted', accepted_cnt,
        'sold', sold_cnt,
        'filtered', filtered_cnt,
        'payout', payout_sum
      ) ORDER BY cnt DESC, clicks DESC)
      FROM (
        SELECT
          landing_key,
          count(*) FILTER (WHERE src = 'click')::int AS clicks,
          count(*) FILTER (WHERE src = 'lead')::int AS cnt,
          count(*) FILTER (WHERE src = 'lead' AND status IN ('accepted', 'sold'))::int AS accepted_cnt,
          count(*) FILTER (WHERE src = 'lead' AND status = 'sold')::int AS sold_cnt,
          count(*) FILTER (WHERE src = 'lead' AND status IN ('filtered', 'rejected'))::int AS filtered_cnt,
          COALESCE(sum(payout) FILTER (WHERE src = 'lead' AND status = 'sold'), 0)::numeric AS payout_sum
        FROM activity
        GROUP BY landing_key
      ) lp
    ), '[]'::jsonb),
    'by_sub_source', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'key', sub_key,
        'label', sub_key,
        'clicks', clicks,
        'sent', cnt,
        'accepted', accepted_cnt,
        'sold', sold_cnt,
        'filtered', filtered_cnt,
        'payout', payout_sum
      ) ORDER BY cnt DESC, clicks DESC)
      FROM (
        SELECT
          sub_key,
          count(*) FILTER (WHERE src = 'click')::int AS clicks,
          count(*) FILTER (WHERE src = 'lead')::int AS cnt,
          count(*) FILTER (WHERE src = 'lead' AND status IN ('accepted', 'sold'))::int AS accepted_cnt,
          count(*) FILTER (WHERE src = 'lead' AND status = 'sold')::int AS sold_cnt,
          count(*) FILTER (WHERE src = 'lead' AND status IN ('filtered', 'rejected'))::int AS filtered_cnt,
          COALESCE(sum(payout) FILTER (WHERE src = 'lead' AND status = 'sold'), 0)::numeric AS payout_sum
        FROM activity
        GROUP BY sub_key
      ) s
    ), '[]'::jsonb)
  )
  INTO v_result
  FROM totals t;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.affiliate_dashboard_aggregates(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.affiliate_dashboard_aggregates(text, text, text) TO authenticated;

COMMENT ON FUNCTION public.affiliate_dashboard_aggregates(text, text, text) IS
  'Aggregate-only dashboard metrics for the session affiliate, including that affiliate''s rotator clicks. Landing rows are URLs. p_subid selects subid1, subid2 (default), or subid3. Never returns lead fields or click ids.';
