# M04 PR Review — Independent findings

PR: https://github.com/jaydeepjivani/Affluxa/pull/22  
Reviewer role: independent senior engineer (automated workflow Stage 4)  
Date: 2026-11-17 (Asia/Calcutta)

## Findings

| ID | Severity | Finding | Status |
|---|---|---|---|
| F1 | High | `validateRotatorDestinationWrite` accepted https private/local hosts; must reuse `validateDestinationUrl` | Fixed |
| F2 | High | SQL `reserve_rotator_accepted_conversion` could overshoot cap when `rotator_daily_stats` row missing (no row to `FOR UPDATE`) | Fixed |
| F3 | Medium | `decodeURIComponent` on macro templates could throw on literal `%` sequences | Fixed |
| F4 | Medium | Non-UUID rotator/destination IDs bypassed daily cap enforcement in RPC fallback path | Fixed (skip) |
| F5 | Medium | Business date used `now()` instead of event `occurred_at` for late accepted events | Fixed (`p_occurred_at`) |
| F6 | Medium | Dead/dummy validation in `setRotatorStatus` | Fixed |
| F7 | Low | Live Supabase redirect persistence deferred to ADR-026 / existing BLOCKERS | Accepted / documented |
| F8 | Informational | `next lint` CLI broken on Next 16 in this environment (pre-existing) | Documented |

## Notes
- Affiliate isolation: `rotators.manage` admin-only; public `/r` is intentional.
- Concurrency unit tests cover in-memory ledger; SQL race fixed with transaction advisory lock + conditional upsert.
