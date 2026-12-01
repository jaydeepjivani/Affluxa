-- Soft-delete support for admin and portal records.
-- A row stays in place (foreign keys keep working) and disappears from lists
-- once deleted_at is set. The acting admin is stored in deleted_by, and the
-- application writes a separate admin_audit_logs row for the deletion.
-- Rollback: drop the deleted_at / deleted_by columns and the policies added below.

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'affiliate_companies',
    'profiles',
    'campaigns',
    'landing_pages',
    'affiliate_campaigns',
    'campaign_parameter_profiles',
    'campaign_parameter_mappings',
    'tracking_link_generations',
    'leads',
    'postback_configs',
    'postback_logs',
    'rotators',
    'rotator_destinations',
    'integrations',
    'integration_api_keys',
    'integration_request_logs',
    'notification_templates',
    'notification_rules',
    'notification_logs',
    'notification_queue',
    'affiliate_invoices',
    'affiliate_invoice_documents',
    'invoice_payment_history',
    'admin_audit_logs'
  ]
  LOOP
    EXECUTE format(
      'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS deleted_at timestamptz',
      tbl
    );
    EXECUTE format(
      'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL',
      tbl
    );
    IF tbl = 'integration_request_logs' THEN
      EXECUTE
        'CREATE INDEX IF NOT EXISTS integration_request_logs_not_deleted_idx ON public.integration_request_logs (received_at DESC) WHERE deleted_at IS NULL';
    ELSE
      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS %I ON public.%I (created_at DESC) WHERE deleted_at IS NULL',
        tbl || '_not_deleted_idx',
        tbl
      );
    END IF;
  END LOOP;
END $$;

COMMENT ON COLUMN public.campaigns.deleted_at IS
  'Set when an admin deletes the record. Lists hide rows where this is not null.';

-- Authenticated admins need UPDATE to stamp deleted_at on log tables that
-- previously allowed only SELECT/INSERT.
GRANT UPDATE ON TABLE public.admin_audit_logs TO authenticated;
GRANT UPDATE ON TABLE public.postback_logs TO authenticated;
GRANT UPDATE ON TABLE public.notification_logs TO authenticated;
GRANT UPDATE ON TABLE public.integration_request_logs TO authenticated;
GRANT UPDATE ON TABLE public.notification_queue TO authenticated;

DROP POLICY IF EXISTS admin_audit_logs_admin_update ON public.admin_audit_logs;
CREATE POLICY admin_audit_logs_admin_update
  ON public.admin_audit_logs
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS postback_logs_admin_update ON public.postback_logs;
CREATE POLICY postback_logs_admin_update
  ON public.postback_logs
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS notification_logs_admin_update ON public.notification_logs;
CREATE POLICY notification_logs_admin_update
  ON public.notification_logs
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS integration_request_logs_admin_update ON public.integration_request_logs;
CREATE POLICY integration_request_logs_admin_update
  ON public.integration_request_logs
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS notification_queue_admin_update ON public.notification_queue;
CREATE POLICY notification_queue_admin_update
  ON public.notification_queue
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Let operators recreate a record that used a unique name after deleting it.
DROP INDEX IF EXISTS public.affiliate_companies_external_affiliate_id_uidx;
CREATE UNIQUE INDEX affiliate_companies_external_affiliate_id_uidx
  ON public.affiliate_companies (external_affiliate_id)
  WHERE external_affiliate_id IS NOT NULL AND deleted_at IS NULL;

DROP INDEX IF EXISTS public.campaigns_external_campaign_id_uidx;
CREATE UNIQUE INDEX campaigns_external_campaign_id_uidx
  ON public.campaigns (external_campaign_id)
  WHERE external_campaign_id IS NOT NULL AND deleted_at IS NULL;

DROP INDEX IF EXISTS public.landing_pages_external_id_uidx;
CREATE UNIQUE INDEX landing_pages_external_id_uidx
  ON public.landing_pages (external_landing_page_id)
  WHERE external_landing_page_id IS NOT NULL AND deleted_at IS NULL;

DROP INDEX IF EXISTS public.rotators_slug_uidx;
CREATE UNIQUE INDEX rotators_slug_uidx
  ON public.rotators (slug)
  WHERE deleted_at IS NULL;

ALTER TABLE public.affiliate_campaigns DROP CONSTRAINT IF EXISTS affiliate_campaigns_unique_pair;
CREATE UNIQUE INDEX IF NOT EXISTS affiliate_campaigns_live_pair_uidx
  ON public.affiliate_campaigns (affiliate_id, campaign_id)
  WHERE deleted_at IS NULL;

ALTER TABLE public.integrations DROP CONSTRAINT IF EXISTS integrations_slug_unique;
CREATE UNIQUE INDEX IF NOT EXISTS integrations_slug_live_uidx
  ON public.integrations (slug)
  WHERE deleted_at IS NULL;

ALTER TABLE public.notification_templates DROP CONSTRAINT IF EXISTS notification_templates_name_unique;
CREATE UNIQUE INDEX IF NOT EXISTS notification_templates_name_live_uidx
  ON public.notification_templates (name)
  WHERE deleted_at IS NULL;

ALTER TABLE public.notification_rules DROP CONSTRAINT IF EXISTS notification_rules_name_unique;
CREATE UNIQUE INDEX IF NOT EXISTS notification_rules_name_live_uidx
  ON public.notification_rules (name)
  WHERE deleted_at IS NULL;

DROP INDEX IF EXISTS public.affiliate_invoices_reference_uidx;
CREATE UNIQUE INDEX affiliate_invoices_reference_uidx
  ON public.affiliate_invoices (invoice_reference)
  WHERE deleted_at IS NULL;

ALTER TABLE public.affiliate_invoices DROP CONSTRAINT IF EXISTS affiliate_invoices_period_unique;
CREATE UNIQUE INDEX IF NOT EXISTS affiliate_invoices_period_live_uidx
  ON public.affiliate_invoices (affiliate_id, period_start, period_end)
  WHERE deleted_at IS NULL;

ALTER TABLE public.campaign_parameter_profiles
  DROP CONSTRAINT IF EXISTS campaign_parameter_profiles_unique_name;
CREATE UNIQUE INDEX IF NOT EXISTS campaign_parameter_profiles_name_live_uidx
  ON public.campaign_parameter_profiles (campaign_id, name)
  WHERE deleted_at IS NULL;
