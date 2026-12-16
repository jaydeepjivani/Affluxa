-- A later payout on the same lead replaces earlier amounts in settlement sums.
-- History rows stay append-only; invoices read the latest row per lead.
-- Rollback: restore sum_affiliate_payout_for_period from 20261117170000_m07_invoice_payment.sql.

CREATE OR REPLACE FUNCTION public.sum_affiliate_payout_for_period(
  p_affiliate_id uuid,
  p_period_start date,
  p_period_end date,
  p_timezone text DEFAULT 'UTC',
  p_currency text DEFAULT 'USD'
)
RETURNS TABLE (gross_amount numeric, event_count bigint, currency text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE(round(sum(latest.payout)::numeric, 2), 0)::numeric AS gross_amount,
    count(*)::bigint AS event_count,
    upper(p_currency) AS currency
  FROM (
    SELECT DISTINCT ON (h.lead_id)
      h.payout,
      h.currency,
      h.occurred_at
    FROM public.lead_payout_history h
    JOIN public.leads l ON l.id = h.lead_id
    WHERE l.affiliate_id = p_affiliate_id
      AND l.deleted_at IS NULL
    ORDER BY h.lead_id, h.occurred_at DESC, h.received_at DESC
  ) latest
  WHERE upper(coalesce(latest.currency, p_currency)) = upper(p_currency)
    AND ((latest.occurred_at AT TIME ZONE p_timezone)::date)
        BETWEEN p_period_start AND p_period_end;
$$;

COMMENT ON FUNCTION public.sum_affiliate_payout_for_period(uuid, date, date, text, text) IS
  'Latest payout per lead in the settlement period (service_role). Earlier history rows are the audit trail.';
