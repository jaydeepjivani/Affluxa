-- M02.3 Landing page registry: approved destinations bound to campaigns.
-- Rollback: DROP POLICY landing_pages_admin_all ON public.landing_pages; DROP TABLE public.landing_pages;

CREATE TABLE IF NOT EXISTS public.landing_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns (id) ON DELETE RESTRICT,
  label text NOT NULL,
  destination_url text NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'approved', 'disabled', 'unhealthy')),
  labels text[] NOT NULL DEFAULT '{}'::text[],
  health_status text NOT NULL DEFAULT 'unknown'
    CHECK (health_status IN ('unknown', 'healthy', 'degraded', 'down')),
  health_checked_at timestamptz,
  health_notes text NOT NULL DEFAULT '',
  external_landing_page_id text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT landing_pages_label_not_blank CHECK (length(trim(label)) > 0),
  CONSTRAINT landing_pages_label_length CHECK (char_length(label) <= 200),
  CONSTRAINT landing_pages_destination_not_blank CHECK (length(trim(destination_url)) > 0),
  CONSTRAINT landing_pages_destination_length CHECK (char_length(destination_url) <= 2048),
  CONSTRAINT landing_pages_health_notes_length CHECK (char_length(health_notes) <= 2000)
);

CREATE UNIQUE INDEX IF NOT EXISTS landing_pages_external_id_uidx
  ON public.landing_pages (external_landing_page_id)
  WHERE external_landing_page_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS landing_pages_campaign_id_idx ON public.landing_pages (campaign_id);
CREATE INDEX IF NOT EXISTS landing_pages_status_idx ON public.landing_pages (status);

DROP TRIGGER IF EXISTS trg_landing_pages_set_updated_at ON public.landing_pages;
CREATE TRIGGER trg_landing_pages_set_updated_at
  BEFORE UPDATE ON public.landing_pages
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.landing_pages IS
  'Admin-approved landing destinations; only validated https URLs may be assigned.';

ALTER TABLE public.landing_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.landing_pages FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.landing_pages FROM anon;
REVOKE ALL ON TABLE public.landing_pages FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.landing_pages TO authenticated;

DROP POLICY IF EXISTS landing_pages_admin_all ON public.landing_pages;
CREATE POLICY landing_pages_admin_all
  ON public.landing_pages
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
