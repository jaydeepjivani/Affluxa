-- Postback templates may use http or https. Private hosts stay blocked in application checks.
-- Rollback:
--   ALTER TABLE public.postback_configs DROP CONSTRAINT IF EXISTS postback_configs_url_http;
--   ALTER TABLE public.postback_configs
--     ADD CONSTRAINT postback_configs_url_https CHECK (url_template ~* '^https://');

ALTER TABLE public.postback_configs
  DROP CONSTRAINT IF EXISTS postback_configs_url_https;

ALTER TABLE public.postback_configs
  DROP CONSTRAINT IF EXISTS postback_configs_url_http;

ALTER TABLE public.postback_configs
  ADD CONSTRAINT postback_configs_url_http
  CHECK (url_template ~* '^https?://');
