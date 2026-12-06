-- v2 bearer auth looks up integration_api_keys by secret_hash.
-- Rollback: DROP INDEX IF EXISTS public.integration_api_keys_secret_hash_unique;

CREATE UNIQUE INDEX IF NOT EXISTS integration_api_keys_secret_hash_unique
  ON public.integration_api_keys (secret_hash);
