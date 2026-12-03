-- Custom tracking domains. A campaign selects one domain; partner clicks on that
-- host are counted on rotator_clicks and redirected by the existing /r handler.
-- Rollback:
--   ALTER TABLE public.rotator_clicks DROP COLUMN IF EXISTS tracking_hostname;
--   ALTER TABLE public.rotator_clicks DROP COLUMN IF EXISTS tracking_domain_id;
--   ALTER TABLE public.campaigns DROP COLUMN IF EXISTS tracking_domain_id;
--   DROP TABLE IF EXISTS public.tracking_domains;

CREATE TABLE IF NOT EXISTS public.tracking_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hostname text NOT NULL,
  label text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending_dns'
    CHECK (status IN ('pending_dns', 'active', 'disabled')),
  verification_token text NOT NULL,
  cname_target text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  last_checked_at timestamptz,
  last_error text,
  check_report jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  CONSTRAINT tracking_domains_hostname_format CHECK (hostname = lower(hostname) AND hostname !~ '[:/]'),
  CONSTRAINT tracking_domains_label_length CHECK (char_length(label) <= 200),
  CONSTRAINT tracking_domains_token_not_blank CHECK (length(trim(verification_token)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS tracking_domains_hostname_uidx
  ON public.tracking_domains (hostname)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS tracking_domains_one_default_uidx
  ON public.tracking_domains ((true))
  WHERE is_default = true AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS tracking_domains_not_deleted_idx
  ON public.tracking_domains (created_at DESC)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_tracking_domains_set_updated_at ON public.tracking_domains;
CREATE TRIGGER trg_tracking_domains_set_updated_at
  BEFORE UPDATE ON public.tracking_domains
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.tracking_domains IS
  'Customer tracking hostnames. Clicks count only when the request host matches an active domain selected on the campaign.';

ALTER TABLE public.tracking_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracking_domains FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.tracking_domains FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tracking_domains TO authenticated;

DROP POLICY IF EXISTS tracking_domains_admin_all ON public.tracking_domains;
CREATE POLICY tracking_domains_admin_all
  ON public.tracking_domains
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS tracking_domain_id uuid REFERENCES public.tracking_domains (id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS campaigns_tracking_domain_idx
  ON public.campaigns (tracking_domain_id)
  WHERE tracking_domain_id IS NOT NULL AND deleted_at IS NULL;

COMMENT ON COLUMN public.campaigns.tracking_domain_id IS
  'Optional tracking host for partner links. Null keeps the app-origin rotator URL.';

ALTER TABLE public.rotator_clicks
  ADD COLUMN IF NOT EXISTS tracking_domain_id uuid REFERENCES public.tracking_domains (id) ON DELETE SET NULL;

ALTER TABLE public.rotator_clicks
  ADD COLUMN IF NOT EXISTS tracking_hostname text;

CREATE INDEX IF NOT EXISTS rotator_clicks_domain_idx
  ON public.rotator_clicks (tracking_domain_id, created_at DESC)
  WHERE tracking_domain_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS rotator_clicks_affiliate_campaign_idx
  ON public.rotator_clicks (affiliate_id, campaign_id, created_at DESC);

COMMENT ON COLUMN public.rotator_clicks.tracking_domain_id IS
  'Domain that received the click. Null for app-host rotator traffic. Verify probes are not inserted.';
