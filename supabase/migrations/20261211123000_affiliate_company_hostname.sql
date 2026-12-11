-- An affiliate belongs to one company site. The same email may exist on
-- another site. Sign-in uses the request host to open that affiliate.
-- Rollback:
--   DROP INDEX IF EXISTS public.affiliate_companies_host_email_live_uidx;
--   ALTER TABLE public.affiliate_companies DROP COLUMN IF EXISTS hostname;
--   (recreate affiliate_companies_name_email_live_uidx only if that older rule is still wanted)

ALTER TABLE public.affiliate_companies
  ADD COLUMN IF NOT EXISTS hostname text;

ALTER TABLE public.affiliate_companies
  DROP CONSTRAINT IF EXISTS affiliate_companies_hostname_fkey;

ALTER TABLE public.affiliate_companies
  ADD CONSTRAINT affiliate_companies_hostname_fkey
  FOREIGN KEY (hostname) REFERENCES public.host_brands (hostname);

DROP INDEX IF EXISTS public.affiliate_companies_name_email_live_uidx;

CREATE UNIQUE INDEX IF NOT EXISTS affiliate_companies_host_email_live_uidx
  ON public.affiliate_companies (hostname, lower(trim(company_email)))
  WHERE hostname IS NOT NULL
    AND company_email IS NOT NULL
    AND length(trim(company_email)) > 0
    AND deleted_at IS NULL;

COMMENT ON COLUMN public.affiliate_companies.hostname IS
  'Company site this affiliate signs in on, such as leads.adafftech.com or crm.adtekneka.com.';
