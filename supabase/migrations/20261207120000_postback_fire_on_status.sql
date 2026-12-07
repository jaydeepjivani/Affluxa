-- Optional lead-status gate on postbacks, and the status recorded on each attempt.
-- Rollback:
--   ALTER TABLE public.postback_logs DROP COLUMN IF EXISTS lead_status;
--   ALTER TABLE public.postback_configs DROP COLUMN IF EXISTS fire_on_status;

ALTER TABLE public.postback_configs
  ADD COLUMN IF NOT EXISTS fire_on_status text[] NOT NULL DEFAULT '{}'::text[];

ALTER TABLE public.postback_configs
  DROP CONSTRAINT IF EXISTS postback_configs_fire_on_status_known;

ALTER TABLE public.postback_configs
  ADD CONSTRAINT postback_configs_fire_on_status_known
  CHECK (
    fire_on_status <@ ARRAY['created', 'accepted', 'filtered', 'sold', 'rejected', 'corrected']::text[]
  );

COMMENT ON COLUMN public.postback_configs.fire_on_status IS
  'When non-empty, the postback fires only if the lead status is in this list. Empty fires for every status of the selected events.';

ALTER TABLE public.postback_logs
  ADD COLUMN IF NOT EXISTS lead_status text;

COMMENT ON COLUMN public.postback_logs.lead_status IS
  'Lead status supplied when this attempt was planned. Null for attempts recorded before the column existed.';

CREATE INDEX IF NOT EXISTS postback_logs_external_lead_idx
  ON public.postback_logs (external_lead_id);

-- Column-level grants from M05 do not include columns added later.
GRANT SELECT (fire_on_status) ON TABLE public.postback_configs TO authenticated;
GRANT INSERT (fire_on_status) ON TABLE public.postback_configs TO authenticated;
GRANT UPDATE (fire_on_status) ON TABLE public.postback_configs TO authenticated;
