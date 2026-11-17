-- M05 review hardening (F1–F3, F14): secret column revoke, notification insert
-- guards, rotator safe RPC, invoice grant cleanup.
-- Rollback notes in docs/baseline/M05_PR_REVIEW.md.

-- ---------------------------------------------------------------------------
-- F1: Affiliates (and authenticated clients) must never SELECT secret ciphertext.
-- ---------------------------------------------------------------------------
REVOKE ALL ON TABLE public.postback_configs FROM authenticated;
GRANT SELECT (
  id, affiliate_id, campaign_id, name, status, url_template, fire_on,
  http_method, secret_header_name, created_at, updated_at
) ON TABLE public.postback_configs TO authenticated;
GRANT INSERT (
  id, affiliate_id, campaign_id, name, status, url_template, fire_on,
  http_method, secret_header_name, secret_encrypted, created_at, updated_at
) ON TABLE public.postback_configs TO authenticated;
GRANT UPDATE (
  campaign_id, name, status, url_template, fire_on, http_method,
  secret_header_name, secret_encrypted, updated_at
) ON TABLE public.postback_configs TO authenticated;
GRANT DELETE ON TABLE public.postback_configs TO authenticated;

COMMENT ON COLUMN public.postback_configs.secret_encrypted IS
  'Server-side encrypted secret; SELECT revoked from authenticated (M05 F1 / ADR-022).';

-- ---------------------------------------------------------------------------
-- F2: Affiliates cannot insert already-verified rows or forge suspension state.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_affiliate_notification_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    NEW.verification_status := 'unverified';
    NEW.admin_suspended := false;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_affiliate_notification_settings_before_insert
  ON public.affiliate_notification_settings;
CREATE TRIGGER trg_affiliate_notification_settings_before_insert
  BEFORE INSERT ON public.affiliate_notification_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_affiliate_notification_insert();

DROP POLICY IF EXISTS affiliate_notification_settings_affiliate_insert
  ON public.affiliate_notification_settings;
CREATE POLICY affiliate_notification_settings_affiliate_insert
  ON public.affiliate_notification_settings
  FOR INSERT TO authenticated
  WITH CHECK (
    public.current_profile_is_active()
    AND affiliate_id = public.current_affiliate_id()
    AND admin_suspended = false
    AND verification_status = 'unverified'
  );

-- ---------------------------------------------------------------------------
-- F3: Remove broad rotator table SELECT for affiliates; expose safe RPC only.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS rotators_affiliate_assigned_select ON public.rotators;
DROP POLICY IF EXISTS rotator_campaigns_affiliate_select ON public.rotator_campaigns;

CREATE OR REPLACE FUNCTION public.list_affiliate_rotator_links()
RETURNS TABLE (
  id uuid,
  name text,
  slug text,
  status text,
  campaign_id uuid
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    r.id,
    r.name,
    r.slug,
    r.status,
    rc.campaign_id
  FROM public.rotators r
  JOIN public.rotator_campaigns rc ON rc.rotator_id = r.id
  WHERE r.status = 'active'
    AND public.current_profile_is_active()
    AND public.current_affiliate_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.affiliate_campaigns ac
      WHERE ac.campaign_id = rc.campaign_id
        AND ac.affiliate_id = public.current_affiliate_id()
        AND ac.status = 'active'
    );
$$;

REVOKE ALL ON FUNCTION public.list_affiliate_rotator_links() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_affiliate_rotator_links() TO authenticated;

COMMENT ON FUNCTION public.list_affiliate_rotator_links() IS
  'M05 F3: affiliate rotator link metadata only (no notes/weights/caps/destinations).';

-- ---------------------------------------------------------------------------
-- F14: Remove unused UPDATE grant on invoices until M07 needs it.
-- ---------------------------------------------------------------------------
REVOKE UPDATE ON TABLE public.affiliate_invoices FROM authenticated;
GRANT SELECT ON TABLE public.affiliate_invoices TO authenticated;
