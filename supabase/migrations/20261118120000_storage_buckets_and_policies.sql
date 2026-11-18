-- Live ops: private Storage buckets for branding assets and invoice documents.
-- Forward: create buckets + RLS policies for storage.objects.
-- Rollback: DROP POLICY ... ; DELETE FROM storage.buckets WHERE id IN (...);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'branding-private',
    'branding-private',
    false,
    26214400,
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/gif']
  ),
  (
    'invoices-private',
    'invoices-private',
    false,
    26214400,
    ARRAY['application/pdf', 'image/png', 'image/jpeg']
  )
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Note: do not COMMENT ON storage.buckets — role is not table owner on hosted Supabase.

-- Branding: admins manage; authenticated users may read (theme assets).
DROP POLICY IF EXISTS branding_private_admin_all ON storage.objects;
CREATE POLICY branding_private_admin_all
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'branding-private'
    AND public.is_admin()
  )
  WITH CHECK (
    bucket_id = 'branding-private'
    AND public.is_admin()
  );

DROP POLICY IF EXISTS branding_private_authenticated_select ON storage.objects;
CREATE POLICY branding_private_authenticated_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id = 'branding-private');

-- Invoices: admins all; affiliates only their own folder prefix invoices/{affiliate_id}/...
DROP POLICY IF EXISTS invoices_private_admin_all ON storage.objects;
CREATE POLICY invoices_private_admin_all
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'invoices-private'
    AND public.is_admin()
  )
  WITH CHECK (
    bucket_id = 'invoices-private'
    AND public.is_admin()
  );

DROP POLICY IF EXISTS invoices_private_affiliate_select ON storage.objects;
CREATE POLICY invoices_private_affiliate_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'invoices-private'
    AND public.current_affiliate_id() IS NOT NULL
    AND (storage.foldername(name))[1] = public.current_affiliate_id()::text
  );

DROP POLICY IF EXISTS invoices_private_affiliate_insert ON storage.objects;
CREATE POLICY invoices_private_affiliate_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'invoices-private'
    AND public.current_affiliate_id() IS NOT NULL
    AND (storage.foldername(name))[1] = public.current_affiliate_id()::text
  );
