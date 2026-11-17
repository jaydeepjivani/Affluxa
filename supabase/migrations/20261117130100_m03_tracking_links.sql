-- M03.5 Tracking link generation records (admin + future affiliate portal).
-- Rollback: DROP TABLE public.tracking_link_generations;

CREATE TABLE IF NOT EXISTS public.tracking_link_generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id uuid NOT NULL REFERENCES public.affiliate_companies (id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.campaigns (id) ON DELETE CASCADE,
  landing_page_id uuid REFERENCES public.landing_pages (id) ON DELETE SET NULL,
  base_url text NOT NULL,
  generated_url text NOT NULL,
  click_id text NOT NULL,
  params jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT tracking_link_generations_base_url_https CHECK (
    base_url ~* '^https?://'
  ),
  CONSTRAINT tracking_link_generations_click_id_not_blank CHECK (
    length(trim(click_id)) > 0
  )
);

CREATE INDEX IF NOT EXISTS tracking_link_generations_affiliate_idx
  ON public.tracking_link_generations (affiliate_id, created_at DESC);
CREATE INDEX IF NOT EXISTS tracking_link_generations_campaign_idx
  ON public.tracking_link_generations (campaign_id, created_at DESC);
CREATE INDEX IF NOT EXISTS tracking_link_generations_click_id_idx
  ON public.tracking_link_generations (click_id);

COMMENT ON TABLE public.tracking_link_generations IS
  'Audit of generated tracking links (M03.5). Affiliate identity is locked server-side.';

ALTER TABLE public.tracking_link_generations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracking_link_generations FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.tracking_link_generations FROM anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.tracking_link_generations TO authenticated;

-- Admin full read/insert. Affiliate SELECT of own rows lands in M05.
DROP POLICY IF EXISTS tracking_link_generations_admin_all ON public.tracking_link_generations;
CREATE POLICY tracking_link_generations_admin_all
  ON public.tracking_link_generations
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
