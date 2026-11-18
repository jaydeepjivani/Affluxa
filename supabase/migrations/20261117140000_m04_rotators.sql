-- M04 Dynamic Link Rotator: configuration, destinations, clicks, daily stats.
-- Extends M09.9 rotator_accepted_conversions stub.
-- Rollback notes at bottom.

CREATE TABLE IF NOT EXISTS public.rotators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'paused', 'archived')),
  timezone text NOT NULL DEFAULT 'UTC',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT rotators_name_not_blank CHECK (length(trim(name)) > 0),
  CONSTRAINT rotators_name_length CHECK (char_length(name) <= 200),
  CONSTRAINT rotators_slug_not_blank CHECK (length(trim(slug)) > 0),
  CONSTRAINT rotators_slug_length CHECK (char_length(slug) <= 80),
  CONSTRAINT rotators_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT rotators_notes_length CHECK (char_length(notes) <= 5000)
);

CREATE UNIQUE INDEX IF NOT EXISTS rotators_slug_uidx ON public.rotators (slug);
CREATE INDEX IF NOT EXISTS rotators_status_idx ON public.rotators (status);

DROP TRIGGER IF EXISTS trg_rotators_set_updated_at ON public.rotators;
CREATE TRIGGER trg_rotators_set_updated_at
  BEFORE UPDATE ON public.rotators
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.rotators IS
  'Admin-configured weighted link rotators with timezone-scoped daily caps (M04).';

CREATE TABLE IF NOT EXISTS public.rotator_destinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rotator_id uuid NOT NULL REFERENCES public.rotators (id) ON DELETE CASCADE,
  landing_page_id uuid NOT NULL REFERENCES public.landing_pages (id) ON DELETE RESTRICT,
  label text NOT NULL,
  weight integer NOT NULL DEFAULT 1
    CHECK (weight >= 1 AND weight <= 10000),
  daily_cap integer
    CHECK (daily_cap IS NULL OR (daily_cap >= 0 AND daily_cap <= 10000000)),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused')),
  is_fallback boolean NOT NULL DEFAULT false,
  current_weight integer NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0
    CHECK (sort_order >= 0 AND sort_order <= 100000),
  destination_url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT rotator_destinations_label_not_blank CHECK (length(trim(label)) > 0),
  CONSTRAINT rotator_destinations_label_length CHECK (char_length(label) <= 200),
  CONSTRAINT rotator_destinations_url_https CHECK (destination_url ~* '^https://'),
  CONSTRAINT rotator_destinations_url_length CHECK (char_length(destination_url) <= 2048),
  CONSTRAINT rotator_destinations_fallback_no_cap CHECK (
    is_fallback = false OR daily_cap IS NULL
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS rotator_destinations_one_fallback_uidx
  ON public.rotator_destinations (rotator_id)
  WHERE is_fallback = true;

CREATE INDEX IF NOT EXISTS rotator_destinations_rotator_idx
  ON public.rotator_destinations (rotator_id, status);

DROP TRIGGER IF EXISTS trg_rotator_destinations_set_updated_at ON public.rotator_destinations;
CREATE TRIGGER trg_rotator_destinations_set_updated_at
  BEFORE UPDATE ON public.rotator_destinations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.rotator_destinations IS
  'Weighted rotator destinations; optional global daily accepted-lead caps; one fallback per rotator.';

CREATE TABLE IF NOT EXISTS public.rotator_destination_params (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id uuid NOT NULL REFERENCES public.rotator_destinations (id) ON DELETE CASCADE,
  param_key text NOT NULL,
  macro_template text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT rotator_destination_params_key_format CHECK (param_key ~ '^[a-zA-Z0-9_.-]{1,64}$'),
  CONSTRAINT rotator_destination_params_template_length CHECK (char_length(macro_template) <= 2048),
  CONSTRAINT rotator_destination_params_unique UNIQUE (destination_id, param_key)
);

CREATE TABLE IF NOT EXISTS public.rotator_campaigns (
  rotator_id uuid NOT NULL REFERENCES public.rotators (id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.campaigns (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (rotator_id, campaign_id)
);

CREATE TABLE IF NOT EXISTS public.rotator_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  click_id text NOT NULL,
  rotator_id uuid NOT NULL REFERENCES public.rotators (id) ON DELETE CASCADE,
  destination_id uuid NOT NULL REFERENCES public.rotator_destinations (id) ON DELETE RESTRICT,
  landing_page_id uuid REFERENCES public.landing_pages (id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES public.campaigns (id) ON DELETE SET NULL,
  affiliate_id uuid REFERENCES public.affiliate_companies (id) ON DELETE SET NULL,
  is_fallback boolean NOT NULL DEFAULT false,
  redirect_url text NOT NULL,
  business_date date NOT NULL,
  subid text,
  subid1 text,
  subid2 text,
  subid3 text,
  source text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT rotator_clicks_click_id_not_blank CHECK (length(trim(click_id)) > 0),
  CONSTRAINT rotator_clicks_click_id_unique UNIQUE (click_id)
);

CREATE INDEX IF NOT EXISTS rotator_clicks_rotator_date_idx
  ON public.rotator_clicks (rotator_id, business_date);
CREATE INDEX IF NOT EXISTS rotator_clicks_destination_idx
  ON public.rotator_clicks (destination_id, business_date);

COMMENT ON TABLE public.rotator_clicks IS
  'Per-redirect attribution records with unique click_id (M04.3).';

CREATE TABLE IF NOT EXISTS public.rotator_daily_stats (
  rotator_id uuid NOT NULL REFERENCES public.rotators (id) ON DELETE CASCADE,
  destination_id uuid NOT NULL REFERENCES public.rotator_destinations (id) ON DELETE CASCADE,
  business_date date NOT NULL,
  accepted_count integer NOT NULL DEFAULT 0 CHECK (accepted_count >= 0),
  sold_count integer NOT NULL DEFAULT 0 CHECK (sold_count >= 0),
  click_count integer NOT NULL DEFAULT 0 CHECK (click_count >= 0),
  fallback_click_count integer NOT NULL DEFAULT 0 CHECK (fallback_click_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (rotator_id, destination_id, business_date)
);

COMMENT ON TABLE public.rotator_daily_stats IS
  'Global per-destination daily counters; accepted_count drives cap eligibility (ADR-005/007).';

CREATE TABLE IF NOT EXISTS public.rotator_conversions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id uuid REFERENCES public.integrations (id) ON DELETE SET NULL,
  external_lead_id text,
  event_id text,
  event_type text NOT NULL,
  rotator_id uuid NOT NULL REFERENCES public.rotators (id) ON DELETE CASCADE,
  destination_id uuid NOT NULL REFERENCES public.rotator_destinations (id) ON DELETE RESTRICT,
  click_id text,
  business_date date NOT NULL,
  is_fallback boolean NOT NULL DEFAULT false,
  counted_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT rotator_conversions_event_unique UNIQUE (integration_id, event_id),
  CONSTRAINT rotator_conversions_accepted_lead_unique
    UNIQUE (integration_id, external_lead_id, event_type)
);

CREATE INDEX IF NOT EXISTS rotator_conversions_rotator_date_idx
  ON public.rotator_conversions (rotator_id, business_date, event_type);

-- Extend M09 accepted conversion stub with business_date / is_fallback when absent.
ALTER TABLE public.rotator_accepted_conversions
  ADD COLUMN IF NOT EXISTS business_date date,
  ADD COLUMN IF NOT EXISTS is_fallback boolean NOT NULL DEFAULT false;

-- Atomic accepted-cap reservation with daily counter bump (replaces M09 stub body).
-- Drop prior stub signature so callers resolve to the hardened overload.
DROP FUNCTION IF EXISTS public.reserve_rotator_accepted_conversion(uuid, text, text, text, text, text);

CREATE OR REPLACE FUNCTION public.reserve_rotator_accepted_conversion(
  p_integration_id uuid,
  p_external_lead_id text,
  p_event_id text,
  p_rotator_id text,
  p_destination_id text,
  p_click_id text DEFAULT NULL,
  p_occurred_at timestamptz DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted integer := 0;
  v_rotator_uuid uuid;
  v_destination_uuid uuid;
  v_timezone text := 'UTC';
  v_business_date date;
  v_is_fallback boolean := false;
  v_daily_cap integer;
  v_accepted integer := 0;
  v_event_at timestamptz;
BEGIN
  IF p_rotator_id IS NULL OR length(trim(p_rotator_id)) = 0
     OR p_destination_id IS NULL OR length(trim(p_destination_id)) = 0 THEN
    RETURN 'skipped';
  END IF;

  -- M04 requires UUID rotator/destination IDs so daily caps can be enforced.
  BEGIN
    v_rotator_uuid := p_rotator_id::uuid;
    v_destination_uuid := p_destination_id::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN 'skipped';
  END;

  SELECT r.timezone, d.is_fallback, d.daily_cap
    INTO v_timezone, v_is_fallback, v_daily_cap
  FROM public.rotators r
  JOIN public.rotator_destinations d ON d.rotator_id = r.id
  WHERE r.id = v_rotator_uuid AND d.id = v_destination_uuid;

  IF NOT FOUND THEN
    RETURN 'skipped';
  END IF;

  IF v_is_fallback THEN
    RETURN 'skipped';
  END IF;

  v_event_at := COALESCE(p_occurred_at, timezone('utc', now()));
  v_business_date := (timezone(v_timezone, v_event_at))::date;

  -- Serialize concurrent accepted events for the same destination/business date.
  PERFORM pg_advisory_xact_lock(
    hashtext(v_rotator_uuid::text),
    hashtext(v_destination_uuid::text || ':' || v_business_date::text)
  );

  INSERT INTO public.rotator_daily_stats (
    rotator_id, destination_id, business_date, accepted_count, updated_at
  ) VALUES (
    v_rotator_uuid, v_destination_uuid, v_business_date, 0, timezone('utc', now())
  )
  ON CONFLICT (rotator_id, destination_id, business_date) DO NOTHING;

  SELECT accepted_count INTO v_accepted
  FROM public.rotator_daily_stats
  WHERE rotator_id = v_rotator_uuid
    AND destination_id = v_destination_uuid
    AND business_date = v_business_date
  FOR UPDATE;

  IF v_daily_cap IS NOT NULL AND v_accepted >= v_daily_cap THEN
    RETURN 'cap_full';
  END IF;

  INSERT INTO public.rotator_accepted_conversions (
    integration_id, external_lead_id, event_id, rotator_id, destination_id, click_id,
    business_date, is_fallback
  ) VALUES (
    p_integration_id, p_external_lead_id, p_event_id, p_rotator_id, p_destination_id, p_click_id,
    v_business_date, false
  )
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS inserted = ROW_COUNT;
  IF inserted = 0 THEN
    RETURN 'duplicate';
  END IF;

  INSERT INTO public.rotator_conversions (
    integration_id, external_lead_id, event_id, event_type,
    rotator_id, destination_id, click_id, business_date, is_fallback
  ) VALUES (
    p_integration_id, p_external_lead_id, p_event_id, 'lead.accepted',
    v_rotator_uuid, v_destination_uuid, p_click_id, v_business_date, false
  )
  ON CONFLICT DO NOTHING;

  UPDATE public.rotator_daily_stats
    SET accepted_count = accepted_count + 1,
        updated_at = timezone('utc', now())
  WHERE rotator_id = v_rotator_uuid
    AND destination_id = v_destination_uuid
    AND business_date = v_business_date
    AND (v_daily_cap IS NULL OR accepted_count < v_daily_cap);

  IF NOT FOUND THEN
    -- Extremely unlikely after FOR UPDATE, but fail closed if cap raced.
    DELETE FROM public.rotator_accepted_conversions
    WHERE integration_id = p_integration_id AND event_id = p_event_id;
    DELETE FROM public.rotator_conversions
    WHERE integration_id = p_integration_id AND event_id = p_event_id;
    RETURN 'cap_full';
  END IF;

  RETURN 'counted';
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_rotator_accepted_conversion(uuid, text, text, text, text, text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reserve_rotator_accepted_conversion(uuid, text, text, text, text, text, timestamptz) TO service_role;

-- RLS: admin-only configuration; clicks/stats readable by admin.
ALTER TABLE public.rotators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotators FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rotator_destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotator_destinations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rotator_destination_params ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotator_destination_params FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rotator_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotator_campaigns FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rotator_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotator_clicks FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rotator_daily_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotator_daily_stats FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rotator_conversions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotator_conversions FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.rotators FROM anon, authenticated;
REVOKE ALL ON TABLE public.rotator_destinations FROM anon, authenticated;
REVOKE ALL ON TABLE public.rotator_destination_params FROM anon, authenticated;
REVOKE ALL ON TABLE public.rotator_campaigns FROM anon, authenticated;
REVOKE ALL ON TABLE public.rotator_clicks FROM anon, authenticated;
REVOKE ALL ON TABLE public.rotator_daily_stats FROM anon, authenticated;
REVOKE ALL ON TABLE public.rotator_conversions FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rotators TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rotator_destinations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rotator_destination_params TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rotator_campaigns TO authenticated;
GRANT SELECT ON TABLE public.rotator_clicks TO authenticated;
GRANT SELECT ON TABLE public.rotator_daily_stats TO authenticated;
GRANT SELECT ON TABLE public.rotator_conversions TO authenticated;

DROP POLICY IF EXISTS rotators_admin_all ON public.rotators;
CREATE POLICY rotators_admin_all ON public.rotators
  FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS rotator_destinations_admin_all ON public.rotator_destinations;
CREATE POLICY rotator_destinations_admin_all ON public.rotator_destinations
  FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS rotator_destination_params_admin_all ON public.rotator_destination_params;
CREATE POLICY rotator_destination_params_admin_all ON public.rotator_destination_params
  FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS rotator_campaigns_admin_all ON public.rotator_campaigns;
CREATE POLICY rotator_campaigns_admin_all ON public.rotator_campaigns
  FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS rotator_clicks_admin_select ON public.rotator_clicks;
CREATE POLICY rotator_clicks_admin_select ON public.rotator_clicks
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS rotator_daily_stats_admin_select ON public.rotator_daily_stats;
CREATE POLICY rotator_daily_stats_admin_select ON public.rotator_daily_stats
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS rotator_conversions_admin_select ON public.rotator_conversions;
CREATE POLICY rotator_conversions_admin_select ON public.rotator_conversions
  FOR SELECT TO authenticated USING (public.is_admin());

-- Rollback (manual):
-- DROP FUNCTION IF EXISTS public.reserve_rotator_accepted_conversion(uuid, text, text, text, text, text);
-- DROP TABLE IF EXISTS public.rotator_conversions, public.rotator_daily_stats, public.rotator_clicks,
--   public.rotator_campaigns, public.rotator_destination_params, public.rotator_destinations, public.rotators;
