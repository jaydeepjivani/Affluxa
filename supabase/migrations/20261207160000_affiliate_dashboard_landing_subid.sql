-- Affiliate dashboard: group landing pages by URL, and sub source by one subid field.
-- Rollback:
--   DROP FUNCTION IF EXISTS public.affiliate_dashboard_aggregates(text, text, text);
--   DROP FUNCTION IF EXISTS public.portal_strip_landing_url(text);
--   DROP FUNCTION IF EXISTS public.portal_strip_query_part(text);
--   Then recreate affiliate_dashboard_aggregates(text, text) from 20261117150000.

CREATE OR REPLACE FUNCTION public.portal_strip_query_part(value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN cut ~* '^https?://' THEN regexp_replace(cut, '^(https?://[^/?#]+)(/[^?#]*)?$', '\1\2', 'i')
    ELSE cut
  END
  FROM (SELECT split_part(COALESCE(value, ''), '?', 1) AS cut) s;
$$;

CREATE OR REPLACE FUNCTION public.portal_strip_landing_url(raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  trimmed text := btrim(COALESCE(raw, ''));
  hash_at integer;
  before_hash text;
  hash_part text;
  base text;
BEGIN
  IF trimmed = '' THEN
    RETURN '';
  END IF;
  hash_at := strpos(trimmed, '#');
  IF hash_at = 0 THEN
    before_hash := trimmed;
    hash_part := '';
  ELSE
    before_hash := substr(trimmed, 1, hash_at - 1);
    hash_part := substr(trimmed, hash_at);
  END IF;
  base := public.portal_strip_query_part(before_hash);
  IF left(hash_part, 2) = '#/' THEN
    RETURN base || public.portal_strip_query_part(hash_part);
  END IF;
  RETURN base;
END;
$$;

REVOKE ALL ON FUNCTION public.portal_strip_query_part(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.portal_strip_landing_url(text) FROM PUBLIC;

DROP FUNCTION IF EXISTS public.affiliate_dashboard_aggregates(text, text);
DROP FUNCTION IF EXISTS public.affiliate_dashboard_aggregates(text, text, text);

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

REVOKE ALL ON FUNCTION public.affiliate_dashboard_aggregates(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.affiliate_dashboard_aggregates(text, text, text) TO authenticated;

COMMENT ON FUNCTION public.affiliate_dashboard_aggregates(text, text, text) IS
  'Aggregate-only affiliate dashboard metrics for the session affiliate. Landing rows are URLs. p_subid selects subid1, subid2 (default), or subid3. Never returns lead fields.';
