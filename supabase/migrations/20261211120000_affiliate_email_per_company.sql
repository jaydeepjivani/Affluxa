-- Company email is unique per affiliate company name, not across the whole system.
-- The same address can belong to company B after it is already used by company A.
-- Soft-deleted rows stay out of the index so the address can be used again.
-- Rollback: DROP INDEX IF EXISTS public.affiliate_companies_name_email_live_uidx;

CREATE UNIQUE INDEX IF NOT EXISTS affiliate_companies_name_email_live_uidx
  ON public.affiliate_companies (lower(trim(name)), lower(trim(company_email)))
  WHERE company_email IS NOT NULL
    AND length(trim(company_email)) > 0
    AND deleted_at IS NULL;

COMMENT ON INDEX public.affiliate_companies_name_email_live_uidx IS
  'One company email per company name. A different company name may reuse the email.';
