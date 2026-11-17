# M01 Foundation Security Review

Review date: 2026-11-17  
Scope: stacked PRs #1, #2, #4–#8 (+ this closeout PR)

## Findings
| Severity | Finding | Evidence | Resolution |
|---|---|---|---|
| Medium | Live RLS/Auth/storage verification unavailable in agent env | No Docker; no Supabase secrets | Documented blockers; SQL playbook + static/unit coverage shipped; **not dismissed** — remains open environmental action |
| Medium | Next.js 16 deprecates `middleware` file convention | Build warning | Behavior still enforces auth redirects; migrate to `proxy` in follow-up polish |
| Low | No prior CI workflow | Repo had none | Added `.github/workflows/foundation-ci.yml` in M01.8 |
| Informational | Affiliate Expo UI shell deferred | M01.3/M01.7 notes | Session gate + nav contract present; full Expo UI in M05 |
| Informational | `lead_projections` is a security stub | M01.4 migration | Full lead sync in M03/M09; affiliate deny policy already enforced |

## Critical / High
None identified in implemented code paths.

## Invariants verified in code/tests
- Service role not referenced in client bundles/examples as exposable value beyond named server env
- Affiliates lack `leads.*` permissions
- No affiliate SELECT policy on `lead_projections`
- Profiles cannot self-escalate role/affiliate_id/is_active
- Settings/branding writes require admin permissions and audit inserts

## Residual risk
Until live multi-identity RLS and Auth E2E run against a real Supabase project, residual Medium environmental risk remains. Do not treat M01 as production-ready without clearing `tracking/BLOCKERS.md`.
