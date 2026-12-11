-- Assign one employee as the manager of a partner.
-- Admin and super admin keep every partner. An employee sees only partners
-- whose manager_id is their profile. Affiliate portal access is unchanged.
-- This file used to share version 20261205120000 with host_brands. Supabase
-- records that version once, so this file never ran and affiliate_companies
-- had no manager_id. Lists that select manager_id then fail. The statements
-- below are idempotent, so a database that already applied them can run again.
-- Rollback: drop the policies this file creates, restore the previous is_admin()
-- policies from earlier migrations, drop staff_sees_affiliate / current_user_is_privileged,
-- drop trg_affiliate_companies_manager, drop affiliate_companies.manager_id.

ALTER TABLE public.affiliate_companies
  ADD COLUMN IF NOT EXISTS manager_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL;

COMMENT ON COLUMN public.affiliate_companies.manager_id IS
  'Employee who manages this partner. Null until an admin assigns one. Admin and super admin see unassigned partners; employees do not.';

CREATE INDEX IF NOT EXISTS affiliate_companies_manager_id_idx
  ON public.affiliate_companies (manager_id)
  WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.enforce_affiliate_manager()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.manager_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = NEW.manager_id
      AND p.role = 'employee'::public.app_role
      AND p.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'manager must be an employee';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_affiliate_companies_manager ON public.affiliate_companies;
CREATE TRIGGER trg_affiliate_companies_manager
  BEFORE INSERT OR UPDATE OF manager_id ON public.affiliate_companies
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_affiliate_manager();

CREATE OR REPLACE FUNCTION public.current_user_is_privileged()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role IN ('admin'::public.app_role, 'super_admin'::public.app_role)
      AND p.is_active = true
      AND p.deleted_at IS NULL
  );
$$;

-- True for admin and super admin, or for an employee when this partner is theirs.
-- Affiliates are never matched here; their own-company policies stay separate.
CREATE OR REPLACE FUNCTION public.staff_sees_affiliate(target uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_is_privileged()
    OR (
      public.current_profile_role() = 'employee'::public.app_role
      AND target IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.affiliate_companies c
        WHERE c.id = target
          AND c.manager_id = auth.uid()
          AND c.deleted_at IS NULL
      )
    );
$$;

GRANT EXECUTE ON FUNCTION public.current_user_is_privileged() TO authenticated;
GRANT EXECUTE ON FUNCTION public.staff_sees_affiliate(uuid) TO authenticated;

-- Partner company: affiliates still read their own row. Employees read rows they manage.
DROP POLICY IF EXISTS affiliate_companies_select_own_or_admin ON public.affiliate_companies;
CREATE POLICY affiliate_companies_select_own_or_admin
  ON public.affiliate_companies
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_privileged()
    OR id = public.current_affiliate_id()
    OR (
      public.current_profile_role() = 'employee'::public.app_role
      AND manager_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS affiliate_companies_admin_write ON public.affiliate_companies;
CREATE POLICY affiliate_companies_admin_write
  ON public.affiliate_companies
  FOR ALL
  TO authenticated
  USING (
    public.current_user_is_privileged()
    OR (
      public.current_profile_role() = 'employee'::public.app_role
      AND manager_id = auth.uid()
    )
  )
  WITH CHECK (
    public.current_user_is_privileged()
    OR (
      public.current_profile_role() = 'employee'::public.app_role
      AND manager_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS affiliate_admin_notes_admin_all ON public.affiliate_admin_notes;
CREATE POLICY affiliate_admin_notes_admin_all
  ON public.affiliate_admin_notes
  FOR ALL
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id))
  WITH CHECK (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS affiliate_campaigns_admin_all ON public.affiliate_campaigns;
CREATE POLICY affiliate_campaigns_admin_all
  ON public.affiliate_campaigns
  FOR ALL
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id))
  WITH CHECK (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS tracking_link_generations_admin_all ON public.tracking_link_generations;
CREATE POLICY tracking_link_generations_admin_all
  ON public.tracking_link_generations
  FOR ALL
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id))
  WITH CHECK (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS postback_configs_admin_all ON public.postback_configs;
CREATE POLICY postback_configs_admin_all
  ON public.postback_configs
  FOR ALL
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id))
  WITH CHECK (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS postback_logs_admin_select ON public.postback_logs;
CREATE POLICY postback_logs_admin_select
  ON public.postback_logs
  FOR SELECT
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS postback_logs_admin_update ON public.postback_logs;
CREATE POLICY postback_logs_admin_update
  ON public.postback_logs
  FOR UPDATE
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id))
  WITH CHECK (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS leads_admin_select ON public.leads;
CREATE POLICY leads_admin_select
  ON public.leads
  FOR SELECT
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS lead_status_history_admin_select ON public.lead_status_history;
CREATE POLICY lead_status_history_admin_select
  ON public.lead_status_history
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.leads l
      WHERE l.id = lead_id
        AND public.staff_sees_affiliate(l.affiliate_id)
    )
  );

DROP POLICY IF EXISTS lead_payout_history_admin_select ON public.lead_payout_history;
CREATE POLICY lead_payout_history_admin_select
  ON public.lead_payout_history
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.leads l
      WHERE l.id = lead_id
        AND public.staff_sees_affiliate(l.affiliate_id)
    )
  );

DROP POLICY IF EXISTS lead_filter_logs_admin_select ON public.lead_filter_logs;
CREATE POLICY lead_filter_logs_admin_select
  ON public.lead_filter_logs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.leads l
      WHERE l.id = lead_id
        AND public.staff_sees_affiliate(l.affiliate_id)
    )
  );

DROP POLICY IF EXISTS affiliate_notification_settings_admin_all ON public.affiliate_notification_settings;
CREATE POLICY affiliate_notification_settings_admin_all
  ON public.affiliate_notification_settings
  FOR ALL
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id))
  WITH CHECK (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS affiliate_invoices_admin_all ON public.affiliate_invoices;
CREATE POLICY affiliate_invoices_admin_all
  ON public.affiliate_invoices
  FOR ALL
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id))
  WITH CHECK (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS affiliate_invoice_documents_admin_all ON public.affiliate_invoice_documents;
CREATE POLICY affiliate_invoice_documents_admin_all
  ON public.affiliate_invoice_documents
  FOR ALL
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id))
  WITH CHECK (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS invoice_payout_snapshots_admin_all ON public.invoice_payout_snapshots;
CREATE POLICY invoice_payout_snapshots_admin_all
  ON public.invoice_payout_snapshots
  FOR ALL
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id))
  WITH CHECK (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS invoice_payment_history_admin_all ON public.invoice_payment_history;
CREATE POLICY invoice_payment_history_admin_all
  ON public.invoice_payment_history
  FOR ALL
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id))
  WITH CHECK (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS notification_status_history_admin_select ON public.notification_status_history;
CREATE POLICY notification_status_history_admin_select
  ON public.notification_status_history
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_privileged()
    OR EXISTS (
      SELECT 1
      FROM public.notification_queue q
      WHERE q.id = queue_id
        AND public.staff_sees_affiliate(q.affiliate_id)
    )
  );

DROP POLICY IF EXISTS notification_logs_admin_select ON public.notification_logs;
CREATE POLICY notification_logs_admin_select
  ON public.notification_logs
  FOR SELECT
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS notification_logs_admin_update ON public.notification_logs;
CREATE POLICY notification_logs_admin_update
  ON public.notification_logs
  FOR UPDATE
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id))
  WITH CHECK (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS notification_queue_admin_select ON public.notification_queue;
CREATE POLICY notification_queue_admin_select
  ON public.notification_queue
  FOR SELECT
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS notification_queue_admin_update ON public.notification_queue;
CREATE POLICY notification_queue_admin_update
  ON public.notification_queue
  FOR UPDATE
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id))
  WITH CHECK (public.staff_sees_affiliate(affiliate_id));

DROP POLICY IF EXISTS rotator_clicks_admin_select ON public.rotator_clicks;
CREATE POLICY rotator_clicks_admin_select
  ON public.rotator_clicks
  FOR SELECT
  TO authenticated
  USING (public.staff_sees_affiliate(affiliate_id));

-- Invoice files live at invoices/{affiliate_id}/...
DROP POLICY IF EXISTS invoices_private_admin_all ON storage.objects;
CREATE POLICY invoices_private_admin_all
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'invoices-private'
    AND (
      public.current_user_is_privileged()
      OR (
        public.current_profile_role() = 'employee'::public.app_role
        AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
        AND public.staff_sees_affiliate(((storage.foldername(name))[1])::uuid)
      )
    )
  )
  WITH CHECK (
    bucket_id = 'invoices-private'
    AND (
      public.current_user_is_privileged()
      OR (
        public.current_profile_role() = 'employee'::public.app_role
        AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
        AND public.staff_sees_affiliate(((storage.foldername(name))[1])::uuid)
      )
    )
  );
