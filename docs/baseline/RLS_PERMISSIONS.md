# Roles, Permissions and RLS Foundation (M01.4)

## Roles
| Role | Portal | Notes |
|---|---|---|
| `super_admin` | Admin | Full permission set |
| `admin` | Admin | Operational admin permissions |
| `affiliate` | Affiliate | Own aggregates/settings only |

Roles live on `public.profiles.role`. Clients cannot INSERT profiles and cannot UPDATE `role` / `affiliate_id` / `is_active` on self (RLS WITH CHECK + security definer helpers).

## Server permissions
Catalog in `@affluxa/shared` (`permissions.ts`). UI navigation must call `requirePermission(...)` / `assertServerPermission` — hiding controls is not authorization.

Affiliates intentionally lack `leads.read` / `leads.manage` (ADR-002).

## RLS posture
| Table | Affiliate | Admin |
|---|---|---|
| `profiles` | self read/update (non-privileged cols) | all |
| `affiliate_companies` | own company read | full |
| `affiliate_admin_notes` | **none** | full (M02.1) |
| `campaigns` | assigned active campaigns only (M02.4) | full |
| `landing_pages` | none | full (M02.3) |
| `affiliate_campaigns` | own **active** rows only | full (M02.4) |
| `admin_audit_logs` | none | read; insert own actor rows (M02.1) |
| `lead_projections` | **none** | read (legacy stub) |
| `leads` / `lead_status_history` / `lead_payout_history` / `lead_filter_logs` | **none** | read (M09/M03) |
| `tracking_link_generations` | none (M05 later) | full (M03.5) |
| `postback_configs` | none (M05 later) | full (M03.6) |
| `postback_logs` | none (M05 later) | read/insert (M03.7) |

`anon` has no table privileges. `FORCE ROW LEVEL SECURITY` is enabled on identity/lead tables.

## Cross-affiliate isolation tests
1. Automated unit tests: permission catalog denies affiliate lead access / settings manage.
2. Static migration tests: assert no affiliate SELECT policy on `lead_projections`.
3. SQL playbook: `supabase/tests/rls_cross_affiliate.sql` (requires live DB + two affiliate identities).

Live multi-identity RLS execution remains blocked without Docker/Supabase credentials.
