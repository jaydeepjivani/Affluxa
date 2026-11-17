# Migration Strategy (M01.2)

## Forward workflow
1. Author SQL under `supabase/migrations/` with UTC timestamp prefixes (`YYYYMMDDHHMMSS_description.sql`).
2. Keep each migration idempotent where practical (`IF NOT EXISTS`, `OR REPLACE`) without hiding destructive mistakes.
3. Document rollback notes in the migration header and in the PR body.
4. Apply locally: `npx supabase start` (requires Docker) then `npx supabase db reset` or `npx supabase migration up`.
5. Apply to linked remote: `npx supabase db push` only with staging/production credentials from a secret store — never from git.
6. Seed non-secret defaults via `supabase/seed/` (enabled in `config.toml` for local reset).

## Rollback / forward strategy
| Approach | When |
|---|---|
| **Forward fix migration** | Preferred in shared environments (staging/prod). Add a new timestamped migration that corrects schema. |
| **Documented down steps** | Each foundation migration header lists reverse DDL for local recovery. |
| **`supabase db reset`** | Local only — destroys local data and reapplies all migrations + seed. |

### M01.2 rollback sketch (local emergency only, reverse order)
1. Drop policies on `admin_audit_logs`, `profiles`, `affiliate_companies`; disable RLS.
2. Drop `admin_audit_logs` and helper functions (`current_profile_*`, `is_admin`, `current_affiliate_id`).
3. Drop `profiles`, then `affiliate_companies`.
4. Drop `set_updated_at()` and type `app_role` if no dependents remain.

Do **not** drop `pgcrypto` in shared environments.

## UUID and constraint conventions
- Primary keys: `uuid` via `gen_random_uuid()` (`pgcrypto`).
- External CI4 identifiers stored in dedicated nullable columns with partial unique indexes.
- Timestamps: `timestamptz` UTC defaults + `set_updated_at` triggers.
- Check constraints enforce role/affiliate invariants and non-blank critical text fields.

## Environments
| Env | Database | Secrets |
|---|---|---|
| local | Supabase CLI / Docker | `.env.local` (gitignored) |
| staging | Supabase project | Cursor/host secret store |
| production | Supabase project | Secret store; human-controlled deploy |

## Authorization / privacy notes for schema foundation
- RLS enabled + forced on identity and audit tables.
- Authenticated clients cannot INSERT profiles (prevents self-provisioned role escalation).
- Affiliates cannot update `role`, `affiliate_id`, or `is_active` on self.
- Audit log writes are not granted to `authenticated` (service role / future security definer writers).
- Full multi-identity RLS test matrix lands in M01.4; live remote apply remains blocked without Supabase credentials (see `tracking/BLOCKERS.md`).

## Observability / failure handling
- Migration failures must stop deploy; do not skip checksum mismatches.
- Prefer explicit SQL errors over silent coercion.
- Record applied migration versions via Supabase migration history table.
