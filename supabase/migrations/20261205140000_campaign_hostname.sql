-- Campaigns belong to one company host. Employees and partners only see
-- campaigns for the host they signed in on. Admin and super admin see every row.
-- Rollback:
--   ALTER TABLE public.campaigns DROP CONSTRAINT IF EXISTS campaigns_hostname_known;
--   DROP INDEX IF EXISTS public.campaigns_hostname_idx;
--   ALTER TABLE public.campaigns DROP COLUMN IF EXISTS hostname;

ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS hostname text;

ALTER TABLE public.campaigns
  DROP CONSTRAINT IF EXISTS campaigns_hostname_known;

ALTER TABLE public.campaigns
  ADD CONSTRAINT campaigns_hostname_known
  CHECK (
    hostname IS NULL
    OR hostname IN ('leads.adafftech.com', 'crm.adtekneka.com')
  );

CREATE INDEX IF NOT EXISTS campaigns_hostname_idx
  ON public.campaigns (hostname)
  WHERE hostname IS NOT NULL AND deleted_at IS NULL;

COMMENT ON COLUMN public.campaigns.hostname IS
  'Company host this campaign is offered on (leads.adafftech.com or crm.adtekneka.com). Null until an admin sets it. Not the click tracking domain.';
