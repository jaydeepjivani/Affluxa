-- M09.9 Downstream stubs for rotator cap accounting + WhatsApp sold queue.
-- Full rotator/WhatsApp modules (M04/M06) extend these tables.

CREATE TABLE IF NOT EXISTS public.rotator_accepted_conversions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id uuid NOT NULL REFERENCES public.integrations (id) ON DELETE CASCADE,
  external_lead_id text NOT NULL,
  event_id text NOT NULL,
  rotator_id text NOT NULL,
  destination_id text NOT NULL,
  click_id text,
  counted_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT rotator_accepted_conversions_lead_unique UNIQUE (integration_id, external_lead_id),
  CONSTRAINT rotator_accepted_conversions_event_unique UNIQUE (integration_id, event_id)
);

CREATE INDEX IF NOT EXISTS rotator_accepted_conversions_rotator_idx
  ON public.rotator_accepted_conversions (rotator_id, destination_id);

COMMENT ON TABLE public.rotator_accepted_conversions IS
  'Idempotent accepted-lead cap credits from integration events (M09.9; extended by M04).';

CREATE TABLE IF NOT EXISTS public.notification_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id uuid NOT NULL REFERENCES public.integrations (id) ON DELETE CASCADE,
  lead_id uuid REFERENCES public.leads (id) ON DELETE SET NULL,
  external_lead_id text NOT NULL,
  event_id text NOT NULL,
  event_type text NOT NULL DEFAULT 'lead.sold',
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'sent', 'failed', 'dead_letter')),
  attempts integer NOT NULL DEFAULT 0,
  payload_redacted jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT notification_queue_event_unique UNIQUE (integration_id, event_id),
  CONSTRAINT notification_queue_sold_lead_unique UNIQUE (integration_id, external_lead_id, event_type)
);

CREATE INDEX IF NOT EXISTS notification_queue_status_idx
  ON public.notification_queue (status, created_at);

DROP TRIGGER IF EXISTS trg_notification_queue_set_updated_at ON public.notification_queue;
CREATE TRIGGER trg_notification_queue_set_updated_at
  BEFORE UPDATE ON public.notification_queue
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.notification_queue IS
  'Async WhatsApp sold-lead enqueue from integration API (M09.9; workers in M06).';

-- Atomic accepted-cap reservation: insert-once per lead.
CREATE OR REPLACE FUNCTION public.reserve_rotator_accepted_conversion(
  p_integration_id uuid,
  p_external_lead_id text,
  p_event_id text,
  p_rotator_id text,
  p_destination_id text,
  p_click_id text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted integer := 0;
BEGIN
  IF p_rotator_id IS NULL OR length(trim(p_rotator_id)) = 0
     OR p_destination_id IS NULL OR length(trim(p_destination_id)) = 0 THEN
    RETURN 'skipped';
  END IF;

  INSERT INTO public.rotator_accepted_conversions (
    integration_id, external_lead_id, event_id, rotator_id, destination_id, click_id
  ) VALUES (
    p_integration_id, p_external_lead_id, p_event_id, p_rotator_id, p_destination_id, p_click_id
  )
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS inserted = ROW_COUNT;
  IF inserted > 0 THEN
    RETURN 'counted';
  END IF;
  RETURN 'duplicate';
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_rotator_accepted_conversion(uuid, text, text, text, text, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.enqueue_sold_whatsapp_notification(
  p_integration_id uuid,
  p_lead_id uuid,
  p_external_lead_id text,
  p_event_id text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted integer := 0;
BEGIN
  INSERT INTO public.notification_queue (
    integration_id, lead_id, external_lead_id, event_id, event_type, status, payload_redacted
  ) VALUES (
    p_integration_id, p_lead_id, p_external_lead_id, p_event_id, 'lead.sold', 'pending',
    jsonb_build_object('external_lead_id', p_external_lead_id, 'event_id', p_event_id)
  )
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS inserted = ROW_COUNT;
  IF inserted > 0 THEN
    RETURN 'queued';
  END IF;
  RETURN 'duplicate';
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_sold_whatsapp_notification(uuid, uuid, text, text) FROM PUBLIC;

ALTER TABLE public.rotator_accepted_conversions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotator_accepted_conversions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.notification_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_queue FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.rotator_accepted_conversions FROM anon, authenticated;
REVOKE ALL ON TABLE public.notification_queue FROM anon, authenticated;
GRANT SELECT ON TABLE public.rotator_accepted_conversions TO authenticated;
GRANT SELECT ON TABLE public.notification_queue TO authenticated;

DROP POLICY IF EXISTS rotator_accepted_conversions_admin_select ON public.rotator_accepted_conversions;
CREATE POLICY rotator_accepted_conversions_admin_select
  ON public.rotator_accepted_conversions
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS notification_queue_admin_select ON public.notification_queue;
CREATE POLICY notification_queue_admin_select
  ON public.notification_queue
  FOR SELECT TO authenticated
  USING (public.is_admin());
