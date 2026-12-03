-- Staff accounts use the same Auth email/password sign-in as admins and affiliates.
-- The new enum value must be committed before later migrations reference it.
-- Rollback: cannot drop a single enum value; leave 'employee' in place.

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'employee';
