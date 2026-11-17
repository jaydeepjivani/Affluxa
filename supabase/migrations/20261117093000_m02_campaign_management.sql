-- M02.2 Campaign management: campaigns table, admin RLS, audit insert grant (idempotent).
-- Rollback:
--   DROP POLICY campaigns_admin_all ON public.campaigns;
--   DROP TABLE public.campaigns;
--   (audit insert policy may be retained if M02.1 also applied)

-- Idempotent audit insert support for admin mutations (also shipped in M02.1).
GRANT INSERT ON TABLE public.admin_audit_logs TO authenticated;
DROP POLICY IF EXISTS admin_audit_logs_admin_insert ON public.admin_audit_logs;
CREATE POLICY admin_audit_logs_admin_insert
  ON public.admin_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin() AND actor_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  vertical text,
  category text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'paused', 'archived')),
  payout_amount numeric(12, 2),
  payout_currency text NOT NULL DEFAULT 'USD'
    CHECK (payout_currency ~ '^[A-Z]{3}$'),
  payout_model text NOT NULL DEFAULT 'CPL'
    CHECK (payout_model IN ('CPL', 'CPA', 'RevShare', 'fixed')),
  daily_cap integer
    CHECK (daily_cap IS NULL OR daily_cap >= 0),
  total_cap integer
    CHECK (total_cap IS NULL OR total_cap >= 0),
  allowed_regions text[] NOT NULL DEFAULT '{}'::text[],
  external_campaign_id text,
  availability_notes text NOT NULL DEFAULT '',
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT campaigns_name_not_blank CHECK (length(trim(name)) > 0),
  CONSTRAINT campaigns_name_length CHECK (char_length(name) <= 200),
  CONSTRAINT campaigns_window_valid CHECK (
    starts_at IS NULL OR ends_at IS NULL OR ends_at >= starts_at
  ),
  CONSTRAINT campaigns_availability_notes_length CHECK (char_length(availability_notes) <= 5000)
);

CREATE UNIQUE INDEX IF NOT EXISTS campaigns_external_campaign_id_uidx
  ON public.campaigns (external_campaign_id)
  WHERE external_campaign_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS campaigns_status_idx ON public.campaigns (status);
CREATE INDEX IF NOT EXISTS campaigns_vertical_idx ON public.campaigns (vertical);
CREATE INDEX IF NOT EXISTS campaigns_category_idx ON public.campaigns (category);

DROP TRIGGER IF EXISTS trg_campaigns_set_updated_at ON public.campaigns;
CREATE TRIGGER trg_campaigns_set_updated_at
  BEFORE UPDATE ON public.campaigns
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.campaigns IS
  'Admin-managed commercial campaigns; affiliate visibility is assignment-scoped in M02.4.';

ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.campaigns FROM anon;
REVOKE ALL ON TABLE public.campaigns FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.campaigns TO authenticated;

-- M02.2: admin-only access. Affiliate read of assigned campaigns lands in M02.4.
DROP POLICY IF EXISTS campaigns_admin_all ON public.campaigns;
CREATE POLICY campaigns_admin_all
  ON public.campaigns
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
