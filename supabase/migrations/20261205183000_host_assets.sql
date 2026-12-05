-- Brand files belong to one company hostname.
-- An existing shared row is copied onto both hosts so neither domain loses a logo,
-- then the shared row is removed. Rollback is not automatic: restoring the old
-- unique asset_key would collapse two host files into one.

ALTER TABLE public.system_assets
  ADD COLUMN IF NOT EXISTS hostname text;

INSERT INTO public.system_assets (
  hostname,
  asset_key,
  storage_path,
  content_type,
  byte_size,
  is_private,
  created_by,
  created_at,
  updated_at
)
SELECT
  host.hostname,
  asset.asset_key,
  asset.storage_path,
  asset.content_type,
  asset.byte_size,
  asset.is_private,
  asset.created_by,
  asset.created_at,
  asset.updated_at
FROM public.system_assets AS asset
CROSS JOIN (
  VALUES ('leads.adafftech.com'), ('crm.adtekneka.com')
) AS host(hostname)
WHERE asset.hostname IS NULL;

DELETE FROM public.system_assets WHERE hostname IS NULL;

ALTER TABLE public.system_assets
  ALTER COLUMN hostname SET NOT NULL;

ALTER TABLE public.system_assets
  DROP CONSTRAINT IF EXISTS system_assets_hostname_known;

ALTER TABLE public.system_assets
  ADD CONSTRAINT system_assets_hostname_known
  CHECK (hostname IN ('leads.adafftech.com', 'crm.adtekneka.com'));

DROP INDEX IF EXISTS public.system_assets_asset_key_uidx;

CREATE UNIQUE INDEX IF NOT EXISTS system_assets_host_asset_uidx
  ON public.system_assets (hostname, asset_key);
