-- M07 Invoice & Payment Management
-- Extends M05 affiliate_invoices / affiliate_invoice_documents stubs.
-- Rollback (destructive): drop M07 tables/columns/functions; restore M05 grants.

-- ---------------------------------------------------------------------------
-- M07.1 Extend invoice model: unique reference, period timezone, audit fields
-- ---------------------------------------------------------------------------
ALTER TABLE public.affiliate_invoices
  ADD COLUMN IF NOT EXISTS invoice_reference text,
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS ledger_event_count integer NOT NULL DEFAULT 0
    CHECK (ledger_event_count >= 0),
  ADD COLUMN IF NOT EXISTS generated_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

-- Backfill references for any stub rows lacking one (stable, unique).
UPDATE public.affiliate_invoices
SET invoice_reference = 'INV-LEGACY-' || substr(replace(id::text, '-', ''), 1, 12)
WHERE invoice_reference IS NULL;

ALTER TABLE public.affiliate_invoices
  ALTER COLUMN invoice_reference SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS affiliate_invoices_reference_uidx
  ON public.affiliate_invoices (invoice_reference);

COMMENT ON COLUMN public.affiliate_invoices.invoice_reference IS
  'M07 unique human reference INV-YYYYMM-#### (ADR-035).';
COMMENT ON COLUMN public.affiliate_invoices.timezone IS
  'IANA timezone used for period boundary calculations (ADR-035).';
COMMENT ON COLUMN public.affiliate_invoices.amount IS
  'Settlement amount rounded half-up to 2 dp from lead payout ledger (ADR-034); stored numeric(18,4).';

-- Amount non-negative guards
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'affiliate_invoices_amount_nonneg'
  ) THEN
    ALTER TABLE public.affiliate_invoices
      ADD CONSTRAINT affiliate_invoices_amount_nonneg CHECK (amount >= 0);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'affiliate_invoices_approved_amount_nonneg'
  ) THEN
    ALTER TABLE public.affiliate_invoices
      ADD CONSTRAINT affiliate_invoices_approved_amount_nonneg
      CHECK (approved_amount IS NULL OR approved_amount >= 0);
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- M07.1 Payout snapshots (immutable generation audit)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.invoice_payout_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.affiliate_invoices (id) ON DELETE CASCADE,
  affiliate_id uuid NOT NULL REFERENCES public.affiliate_companies (id) ON DELETE CASCADE,
  period_start date NOT NULL,
  period_end date NOT NULL,
  currency text NOT NULL,
  gross_amount numeric(18, 4) NOT NULL CHECK (gross_amount >= 0),
  event_count integer NOT NULL CHECK (event_count >= 0),
  ledger_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT invoice_payout_snapshots_period_valid CHECK (period_end >= period_start)
);

CREATE INDEX IF NOT EXISTS invoice_payout_snapshots_invoice_idx
  ON public.invoice_payout_snapshots (invoice_id);

ALTER TABLE public.invoice_payout_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_payout_snapshots FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.invoice_payout_snapshots FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.invoice_payout_snapshots TO authenticated;

DROP POLICY IF EXISTS invoice_payout_snapshots_admin_all ON public.invoice_payout_snapshots;
CREATE POLICY invoice_payout_snapshots_admin_all
  ON public.invoice_payout_snapshots
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS invoice_payout_snapshots_affiliate_select
  ON public.invoice_payout_snapshots;
CREATE POLICY invoice_payout_snapshots_affiliate_select
  ON public.invoice_payout_snapshots
  FOR SELECT TO authenticated
  USING (
    public.current_profile_is_active()
    AND affiliate_id = public.current_affiliate_id()
  );

COMMENT ON TABLE public.invoice_payout_snapshots IS
  'M07 immutable payout ledger snapshot captured at invoice generation.';

-- ---------------------------------------------------------------------------
-- M07.5 Payment status history
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.invoice_payment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.affiliate_invoices (id) ON DELETE CASCADE,
  affiliate_id uuid NOT NULL REFERENCES public.affiliate_companies (id) ON DELETE CASCADE,
  from_status text
    CHECK (from_status IS NULL OR from_status IN ('pending', 'processing', 'paid', 'failed')),
  to_status text NOT NULL
    CHECK (to_status IN ('pending', 'processing', 'paid', 'failed')),
  payment_date date,
  payment_reference text,
  note text,
  actor_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS invoice_payment_history_invoice_idx
  ON public.invoice_payment_history (invoice_id, created_at DESC);
CREATE INDEX IF NOT EXISTS invoice_payment_history_affiliate_idx
  ON public.invoice_payment_history (affiliate_id, created_at DESC);

ALTER TABLE public.invoice_payment_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_payment_history FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.invoice_payment_history FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.invoice_payment_history TO authenticated;

DROP POLICY IF EXISTS invoice_payment_history_admin_all ON public.invoice_payment_history;
CREATE POLICY invoice_payment_history_admin_all
  ON public.invoice_payment_history
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS invoice_payment_history_affiliate_select
  ON public.invoice_payment_history;
CREATE POLICY invoice_payment_history_affiliate_select
  ON public.invoice_payment_history
  FOR SELECT TO authenticated
  USING (
    public.current_profile_is_active()
    AND affiliate_id = public.current_affiliate_id()
  );

COMMENT ON TABLE public.invoice_payment_history IS
  'M07.5 auditable payment status transitions; affiliates see own rows only.';

-- ---------------------------------------------------------------------------
-- M07.2 Period helpers + ledger aggregation (authoritative payout history)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.settlement_month_bounds(
  p_year integer,
  p_month integer,
  p_timezone text DEFAULT 'UTC'
)
RETURNS TABLE (period_start date, period_end date)
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  start_ts timestamptz;
  end_ts timestamptz;
BEGIN
  IF p_year < 2000 OR p_year > 2100 THEN
    RAISE EXCEPTION 'year out of range';
  END IF;
  IF p_month < 1 OR p_month > 12 THEN
    RAISE EXCEPTION 'month out of range';
  END IF;

  start_ts := (make_timestamp(p_year, p_month, 1, 0, 0, 0) AT TIME ZONE p_timezone);
  end_ts := (make_timestamp(
      CASE WHEN p_month = 12 THEN p_year + 1 ELSE p_year END,
      CASE WHEN p_month = 12 THEN 1 ELSE p_month + 1 END,
      1, 0, 0, 0
    ) AT TIME ZONE p_timezone) - interval '1 microsecond';

  period_start := (start_ts AT TIME ZONE p_timezone)::date;
  period_end := (end_ts AT TIME ZONE p_timezone)::date;
  RETURN NEXT;
END;
$$;

COMMENT ON FUNCTION public.settlement_month_bounds(integer, integer, text) IS
  'M07 calendar-month period bounds in an IANA timezone.';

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
    COALESCE(round(sum(h.payout)::numeric, 2), 0)::numeric AS gross_amount,
    count(*)::bigint AS event_count,
    upper(p_currency) AS currency
  FROM public.lead_payout_history h
  JOIN public.leads l ON l.id = h.lead_id
  WHERE l.affiliate_id = p_affiliate_id
    AND upper(coalesce(h.currency, p_currency)) = upper(p_currency)
    AND ((h.occurred_at AT TIME ZONE p_timezone)::date)
        BETWEEN p_period_start AND p_period_end;
$$;

REVOKE ALL ON FUNCTION public.sum_affiliate_payout_for_period(uuid, date, date, text, text)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sum_affiliate_payout_for_period(uuid, date, date, text, text)
  TO service_role;

COMMENT ON FUNCTION public.sum_affiliate_payout_for_period(uuid, date, date, text, text) IS
  'M07.2 authoritative payout ledger sum for invoice generation (service_role).';

-- ---------------------------------------------------------------------------
-- M07.4 Admin UPDATE on invoices (affiliates remain SELECT-only; F14 restored carefully)
-- ---------------------------------------------------------------------------
REVOKE UPDATE ON TABLE public.affiliate_invoices FROM authenticated;
GRANT SELECT ON TABLE public.affiliate_invoices TO authenticated;
-- Admins need UPDATE via is_admin() policy already present (affiliate_invoices_admin_all).
-- Re-grant UPDATE so admin policy WITH CHECK can write; affiliates blocked by policy USING.
GRANT UPDATE ON TABLE public.affiliate_invoices TO authenticated;

-- Affiliates must not UPDATE invoices (status/payment). Restrict via policy:
DROP POLICY IF EXISTS affiliate_invoices_affiliate_update ON public.affiliate_invoices;
-- No affiliate UPDATE policy — SELECT-only for affiliates.

-- ---------------------------------------------------------------------------
-- M07.3 Private storage path contract (bucket configured in ops; path enforced)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_invoice_document_storage_path()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  inv public.affiliate_invoices%ROWTYPE;
BEGIN
  SELECT * INTO inv FROM public.affiliate_invoices WHERE id = NEW.invoice_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invoice document references missing invoice';
  END IF;
  IF NEW.affiliate_id <> inv.affiliate_id THEN
    RAISE EXCEPTION 'invoice document affiliate_id must match invoice owner';
  END IF;
  IF inv.invoice_status NOT IN ('draft', 'awaiting_upload', 'rejected', 'uploaded') THEN
    RAISE EXCEPTION 'invoice document upload not allowed for status %', inv.invoice_status;
  END IF;
  IF NEW.storage_path IS NULL
     OR NEW.storage_path !~ ('^invoices/' || NEW.affiliate_id::text || '/' || NEW.invoice_id::text || '/')
  THEN
    RAISE EXCEPTION 'invoice document storage_path must be invoices/{affiliate_id}/{invoice_id}/{filename}';
  END IF;
  IF position('/' in NEW.filename) > 0 OR position('\' in NEW.filename) > 0 THEN
    RAISE EXCEPTION 'invoice document filename must be a basename';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_invoice_document_storage_path
  ON public.affiliate_invoice_documents;
CREATE TRIGGER trg_guard_invoice_document_storage_path
  BEFORE INSERT OR UPDATE ON public.affiliate_invoice_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_invoice_document_storage_path();

COMMENT ON FUNCTION public.guard_invoice_document_storage_path() IS
  'M07.3 enforces private invoice storage path ownership.';

-- Document content-type allow-list
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'affiliate_invoice_documents_content_type_allowed'
  ) THEN
    ALTER TABLE public.affiliate_invoice_documents
      ADD CONSTRAINT affiliate_invoice_documents_content_type_allowed
      CHECK (content_type IN ('application/pdf', 'image/png', 'image/jpeg'));
  END IF;
END $$;
