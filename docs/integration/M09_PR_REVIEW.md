# Independent PR Review — M09 Lead Ingestion API

**PR:** https://github.com/jaydeepjivani/Affluxa/pull/19  
**Branch:** `cursor/m09-lead-ingestion-api-760a`  
**Reviewer role:** Independent senior engineer (automated Stage 4/6)  
**Date:** 2026-11-17 (Asia/Calcutta)

## Scope reviewed
Full M09 diff: shared ingest engine, migrations, admin Integrations UI, HMAC routes, outbox docs/examples, tests.

## Findings

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| F1 | High | Newly issued HMAC secrets were redirected via `?secret=` query string (browser history/logs/referrer risk). | Fixed: opaque one-time server stash (`stashOneTimeSecret` / `consumeOneTimeSecret`); regression test added. |
| F2 | Medium | Downstream SQL RPCs used `IF FOUND` after `INSERT ON CONFLICT DO NOTHING` (ambiguous). | Fixed: `GET DIAGNOSTICS … ROW_COUNT`. |
| F3 | Medium | Key rotate helper existed without admin API/UI affordance. | Fixed: rotate API route + Rotate button. |
| F4 | Medium | Live Supabase persistence for integrations unavailable in agent env. | Accepted environmental blocker (ADR-019); recorded in `tracking/BLOCKERS.md`. Migrations + in-memory engine remain tested. |
| F5 | Low | CIDR allowlist is conservative (exact/`/32`). | Documented in M09 runbook; acceptable for v1. |
| F6 | Informational | `pnpm lint` / `next lint` project-directory quirk on Next 16 is pre-existing. | No change; typecheck+build gate used. |

## Re-review
After fixes: no unresolved Critical/High/Medium code findings. F4 remains an open ops blocker (not a code-complete blocker), consistent with M01 live-verification handling.

## Test evidence (post-fix)
- `pnpm test:m09` — pass
- `pnpm test` (prior full suite) — pass
- Admin vitest includes one-time secret test — pass
- `pnpm typecheck` — pass
- `pnpm build` with public env stubs — pass
