-- M01.2 foundation: extensions, role enum, shared timestamp helper
-- Forward: apply this migration.
-- Rollback: DROP FUNCTION public.set_updated_at; DROP TYPE public.app_role; (extensions usually retained)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM ('super_admin', 'admin', 'affiliate');
  END IF;
END
$$;

COMMENT ON TYPE public.app_role IS 'AFFLUXA application roles; clients must never self-assign elevated roles.';

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.set_updated_at() IS 'Maintains updated_at UTC timestamps on mutable tables.';
