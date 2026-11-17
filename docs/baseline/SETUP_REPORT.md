# AFFLUXA Setup Report (M01.1)

**Date:** 2026-11-17  
**Agent environment:** Cursor Cloud personal environment (`bd435575-e261-11f1-8120-06b44be262b7`)  
**Repo:** `github.com/jaydeepjivani/Affluxa` (default branch `main`)

## 1. Repository discovery summary
| Item | Finding |
|---|---|
| Application source | **Absent** — kit contains specs/prompts/trackers only |
| Git status at discovery | Clean `main` at `4b03cd4` |
| Spec modules | M01–M09 present under `docs/modules/` |
| Tracker | All tasks `Not Started` |
| CI workflows | None present in repository |
| Package manifests | None (no `package.json` prior to this task) |
| Supabase project linkage | None in repo; no secrets configured in agent env for Supabase |
| Docker / Supabase CLI | Not preinstalled on agent image |
| Node toolchain | Node `v22.23.4`, npm `10.9.9`, pnpm `10.33.4` |
| Network egress | Unrestricted on this agent pod |
| Environment builds | `no_finished_builds` / default image fallback |

## 2. Current repository tree (material paths)
```text
README.md
project-index.json
docs/… (master spec, architecture, roadmap, security, API contract, UI, testing, workflow, decisions, modules)
prompts/… (Execute-Module and helpers)
templates/… (PR + closeout)
tracking/… (IMPLEMENTATION_TRACKER, MODULE_STATUS, PR_LOG, BLOCKERS)
```

## 3. Deployment assumptions (provisional)
Until product/ops confirm hosting:
1. Admin Next.js app deploys as a Node-compatible web runtime (e.g. Vercel, Fly, or container).
2. Affiliate Expo app distributes via EAS / store builds; web target only if later approved.
3. Supabase hosts PostgreSQL, Auth and Storage for all environments.
4. Integration API and rotator redirect initially ship as server routes in the admin/backend deployment; split to dedicated services if latency/scale requires.
5. Background workers may start as scheduled/cron or queue consumers colocated with the API.
6. PR merge and production deploy remain **human-controlled** (ADR-012).

## 4. Environment variables (planned; no secrets committed)
### Shared / server
| Variable | Purpose | Client-exposed? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | Yes (URL only) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key | Yes (RLS-enforced) |
| `SUPABASE_SERVICE_ROLE_KEY` | Privileged server operations | **No** |
| `AFFLUXA_APP_ENV` | `local` / `staging` / `production` | No |
| `AFFLUXA_INTEGRATION_HMAC_SECRET` / key material | CI4 request verification | **No** |
| `GREEN_API_*` | WhatsApp provider credentials | **No** |
| `AFFLUXA_STORAGE_BUCKET_*` | Bucket names for assets/invoices | Server config |

### Admin (`apps/admin`)
| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_APP_URL` | Canonical admin origin |
| Session cookie / auth helpers as required by `@supabase/ssr` | Server-only cookie handling |

### Affiliate (`apps/affiliate`)
| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Anon key |
| `EXPO_PUBLIC_API_BASE_URL` | Restricted affiliate API base |

### Local developer tooling
| Variable | Purpose |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | Optional CLI auth (developer machine / CI secret) |
| `DATABASE_URL` | Optional direct Postgres for migrations/tests |

**.env files must be gitignored.** Provide `.env.example` files from M01.2 onward with placeholder values only.

## 5. Migration and seed strategy (preview for M01.2)
- Store SQL migrations under `supabase/migrations/` with timestamp prefixes.
- Forward-only in shared environments; document rollback SQL notes per migration in PR descriptions.
- Seeds contain non-secret defaults (roles catalog, default system settings, demo branding placeholders).
- Never seed production secrets or real PII.

## 6. Testing baseline available now
| Check | Status |
|---|---|
| Docs / project-index consistency tests | Added in M01.1 (`tests/baseline`) |
| Lint / typecheck / app builds | Not applicable until apps exist (M01.2+) |
| Supabase migration apply | Migrations authored in M01.2; live/`supabase start` blocked without Docker + project credentials |
| RLS multi-identity tests | Planned M01.4 |
| CI GitHub Actions | Not yet present; introduce with foundation scaffolding |

## 7. Authorization, privacy, failure handling, observability (M01.1 coverage)
Documented in `ARCHITECTURE_BASELINE.md` and `RISKS_AND_OPEN_QUESTIONS.md`. Enforcement begins with schema/RLS (M01.2–M01.4) and settings APIs (M01.5).

## 8. Setup commands (post-scaffold target)
```bash
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter admin dev
pnpm --filter affiliate start
# supabase db reset   # when CLI + local/linked project available
```

## 9. Agent/operator runbook notes
1. Read `README.md` → master spec → architecture → module file → tracker.
2. Execute via `prompts/Execute-Module.md` with `Mxx` or `Mxx.n`.
3. Do not merge PRs unless explicitly authorized.
4. Record blockers in `tracking/BLOCKERS.md` with evidence.
