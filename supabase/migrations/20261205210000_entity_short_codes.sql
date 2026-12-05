-- Public 9-digit codes for tracking URLs.
-- Affiliates, campaigns, rotators, destinations, and landing pages share one
-- registry so a code is unique across every module. The code is allocated on
-- insert (and backfilled here for rows that already exist). Internal ids stay
-- UUIDs; links put this short code in affiliate_id / campaign_id and in
-- destination macros.
-- Rollback:
--   DROP TRIGGER IF EXISTS trg_affiliate_companies_short_code ON public.affiliate_companies;
--   DROP TRIGGER IF EXISTS trg_campaigns_short_code ON public.campaigns;
--   DROP TRIGGER IF EXISTS trg_rotators_short_code ON public.rotators;
--   DROP TRIGGER IF EXISTS trg_rotator_destinations_short_code ON public.rotator_destinations;
--   DROP TRIGGER IF EXISTS trg_landing_pages_short_code ON public.landing_pages;
--   ALTER TABLE public.affiliate_companies DROP COLUMN IF EXISTS short_code;
--   ALTER TABLE public.campaigns DROP COLUMN IF EXISTS short_code;
--   ALTER TABLE public.rotators DROP COLUMN IF EXISTS short_code;
--   ALTER TABLE public.rotator_destinations DROP COLUMN IF EXISTS short_code;
--   ALTER TABLE public.landing_pages DROP COLUMN IF EXISTS short_code;
--   DROP FUNCTION IF EXISTS public.assign_entity_short_code();
--   DROP TABLE IF EXISTS public.entity_short_codes;

CREATE TABLE IF NOT EXISTS public.entity_short_codes (
  code text PRIMARY KEY,
  entity_type text NOT NULL
    CHECK (entity_type IN ('affiliate', 'campaign', 'rotator', 'destination', 'landing_page')),
  entity_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT entity_short_codes_format CHECK (code ~ '^[1-9][0-9]{8}$'),
  CONSTRAINT entity_short_codes_entity_unique UNIQUE (entity_type, entity_id)
);

COMMENT ON TABLE public.entity_short_codes IS
  'Globally unique 9-digit public codes. One code never belongs to two records, even across modules.';

-- No RLS: the allocator is a security-definer trigger and must insert here.
-- API roles have no grants, so the table is not reachable from PostgREST.
REVOKE ALL ON TABLE public.entity_short_codes FROM PUBLIC;
REVOKE ALL ON TABLE public.entity_short_codes FROM anon;
REVOKE ALL ON TABLE public.entity_short_codes FROM authenticated;

CREATE OR REPLACE FUNCTION public.assign_entity_short_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  kind text := TG_ARGV[0];
  candidate text;
  attempts integer := 0;
BEGIN
  IF TG_OP = 'UPDATE'
    AND OLD.short_code IS NOT NULL
    AND OLD.short_code ~ '^[1-9][0-9]{8}$' THEN
    NEW.short_code := OLD.short_code;
    RETURN NEW;
  END IF;

  IF NEW.id IS NULL THEN
    NEW.id := gen_random_uuid();
  END IF;

  IF NEW.short_code IS NOT NULL AND NEW.short_code ~ '^[1-9][0-9]{8}$' THEN
    BEGIN
      INSERT INTO public.entity_short_codes (code, entity_type, entity_id)
      VALUES (NEW.short_code, kind, NEW.id);
      RETURN NEW;
    EXCEPTION
      WHEN unique_violation THEN
        NULL;
    END;
  END IF;

  LOOP
    attempts := attempts + 1;
    candidate := (100000000 + floor(random() * 900000000))::bigint::text;
    BEGIN
      INSERT INTO public.entity_short_codes (code, entity_type, entity_id)
      VALUES (candidate, kind, NEW.id);
      NEW.short_code := candidate;
      RETURN NEW;
    EXCEPTION
      WHEN unique_violation THEN
        IF attempts >= 25 THEN
          RAISE EXCEPTION 'short_code allocation failed for %', kind;
        END IF;
    END;
  END LOOP;
END;
$$;

COMMENT ON FUNCTION public.assign_entity_short_code() IS
  'Assigns a unique 9-digit short_code. A code already stored on the row is kept. Trigger-only.';

REVOKE ALL ON FUNCTION public.assign_entity_short_code() FROM PUBLIC;

ALTER TABLE public.affiliate_companies
  ADD COLUMN IF NOT EXISTS short_code text;
ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS short_code text;
ALTER TABLE public.rotators
  ADD COLUMN IF NOT EXISTS short_code text;
ALTER TABLE public.rotator_destinations
  ADD COLUMN IF NOT EXISTS short_code text;
ALTER TABLE public.landing_pages
  ADD COLUMN IF NOT EXISTS short_code text;

DROP TRIGGER IF EXISTS trg_affiliate_companies_short_code ON public.affiliate_companies;
CREATE TRIGGER trg_affiliate_companies_short_code
  BEFORE INSERT OR UPDATE ON public.affiliate_companies
  FOR EACH ROW
  EXECUTE FUNCTION public.assign_entity_short_code('affiliate');

DROP TRIGGER IF EXISTS trg_campaigns_short_code ON public.campaigns;
CREATE TRIGGER trg_campaigns_short_code
  BEFORE INSERT OR UPDATE ON public.campaigns
  FOR EACH ROW
  EXECUTE FUNCTION public.assign_entity_short_code('campaign');

DROP TRIGGER IF EXISTS trg_rotators_short_code ON public.rotators;
CREATE TRIGGER trg_rotators_short_code
  BEFORE INSERT OR UPDATE ON public.rotators
  FOR EACH ROW
  EXECUTE FUNCTION public.assign_entity_short_code('rotator');

DROP TRIGGER IF EXISTS trg_rotator_destinations_short_code ON public.rotator_destinations;
CREATE TRIGGER trg_rotator_destinations_short_code
  BEFORE INSERT OR UPDATE ON public.rotator_destinations
  FOR EACH ROW
  EXECUTE FUNCTION public.assign_entity_short_code('destination');

DROP TRIGGER IF EXISTS trg_landing_pages_short_code ON public.landing_pages;
CREATE TRIGGER trg_landing_pages_short_code
  BEFORE INSERT OR UPDATE ON public.landing_pages
  FOR EACH ROW
  EXECUTE FUNCTION public.assign_entity_short_code('landing_page');

-- Existing rows: touch each null code so the trigger allocates and registers it.
UPDATE public.affiliate_companies SET short_code = NULL WHERE short_code IS NULL;
UPDATE public.campaigns SET short_code = NULL WHERE short_code IS NULL;
UPDATE public.rotators SET short_code = NULL WHERE short_code IS NULL;
UPDATE public.rotator_destinations SET short_code = NULL WHERE short_code IS NULL;
UPDATE public.landing_pages SET short_code = NULL WHERE short_code IS NULL;

ALTER TABLE public.affiliate_companies
  ALTER COLUMN short_code SET NOT NULL;
ALTER TABLE public.campaigns
  ALTER COLUMN short_code SET NOT NULL;
ALTER TABLE public.rotators
  ALTER COLUMN short_code SET NOT NULL;
ALTER TABLE public.rotator_destinations
  ALTER COLUMN short_code SET NOT NULL;
ALTER TABLE public.landing_pages
  ALTER COLUMN short_code SET NOT NULL;

ALTER TABLE public.affiliate_companies
  DROP CONSTRAINT IF EXISTS affiliate_companies_short_code_format;
ALTER TABLE public.affiliate_companies
  ADD CONSTRAINT affiliate_companies_short_code_format CHECK (short_code ~ '^[1-9][0-9]{8}$');
ALTER TABLE public.campaigns
  DROP CONSTRAINT IF EXISTS campaigns_short_code_format;
ALTER TABLE public.campaigns
  ADD CONSTRAINT campaigns_short_code_format CHECK (short_code ~ '^[1-9][0-9]{8}$');
ALTER TABLE public.rotators
  DROP CONSTRAINT IF EXISTS rotators_short_code_format;
ALTER TABLE public.rotators
  ADD CONSTRAINT rotators_short_code_format CHECK (short_code ~ '^[1-9][0-9]{8}$');
ALTER TABLE public.rotator_destinations
  DROP CONSTRAINT IF EXISTS rotator_destinations_short_code_format;
ALTER TABLE public.rotator_destinations
  ADD CONSTRAINT rotator_destinations_short_code_format CHECK (short_code ~ '^[1-9][0-9]{8}$');
ALTER TABLE public.landing_pages
  DROP CONSTRAINT IF EXISTS landing_pages_short_code_format;
ALTER TABLE public.landing_pages
  ADD CONSTRAINT landing_pages_short_code_format CHECK (short_code ~ '^[1-9][0-9]{8}$');

CREATE UNIQUE INDEX IF NOT EXISTS affiliate_companies_short_code_uidx
  ON public.affiliate_companies (short_code);
CREATE UNIQUE INDEX IF NOT EXISTS campaigns_short_code_uidx
  ON public.campaigns (short_code);
CREATE UNIQUE INDEX IF NOT EXISTS rotators_short_code_uidx
  ON public.rotators (short_code);
CREATE UNIQUE INDEX IF NOT EXISTS rotator_destinations_short_code_uidx
  ON public.rotator_destinations (short_code);
CREATE UNIQUE INDEX IF NOT EXISTS landing_pages_short_code_uidx
  ON public.landing_pages (short_code);

COMMENT ON COLUMN public.affiliate_companies.short_code IS
  '9-digit public code used in tracking and partner links. Generated on insert.';
COMMENT ON COLUMN public.campaigns.short_code IS
  '9-digit public code used in tracking and partner links. Generated on insert.';
COMMENT ON COLUMN public.rotators.short_code IS
  '9-digit public code. Generated on insert. The public path still uses the slug.';
COMMENT ON COLUMN public.rotator_destinations.short_code IS
  '9-digit public code forwarded to landing pages. Generated on insert.';
COMMENT ON COLUMN public.landing_pages.short_code IS
  '9-digit public code for this landing page (offer design). Generated on insert.';

-- Partner rotator list includes the rotator code. Campaign and affiliate codes
-- are read from those tables directly.
DROP FUNCTION IF EXISTS public.list_affiliate_rotator_links();
CREATE FUNCTION public.list_affiliate_rotator_links()
RETURNS TABLE (
  id uuid,
  name text,
  slug text,
  status text,
  campaign_id uuid,
  short_code text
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
    rc.campaign_id,
    r.short_code
  FROM public.rotators r
  JOIN public.rotator_campaigns rc ON rc.rotator_id = r.id
  WHERE r.status = 'active'
    AND r.deleted_at IS NULL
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
  'Affiliate rotator link metadata only (no notes/weights/caps/destinations), plus the public short code.';
