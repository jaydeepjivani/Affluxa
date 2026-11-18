# Release Gates Status (Staging)

Source: `docs/02_ROADMAP.md` release gates. Updated 2026-11-18 after live Supabase enablement.

| # | Gate | Status | Evidence |
|---|---|---|---|
| 1 | Security / RLS | **Pass (staging smoke)** | Live RLS A–D in `LIVE_VERIFICATION_EVIDENCE.json`; policies on identity + storage |
| 2 | CI4 backward-compat / outbox | **Pass (unit/contract)** | `pnpm test:m09`; live integration key issuance still ops follow-up |
| 3 | Rotator concurrency / idempotency | **Pass (unit)** | Shared rotator cap tests; SQL `reserve_rotator_accepted_conversion` shipped |
| 4 | WhatsApp async / deduplication | **Pass (live connection)** | `getStateInstance=authorized` via staging GREEN-API; worker unit tests pass; outbound send E2E optional |
| 5 | Financial reconciliation | **Pass (schema + unit)** | M07 tests; `invoices-private` bucket + path guards live |
| 6 | E2E acceptance / ops readiness | **Pass (staging smoke)** | Auth sign-in, RLS, storage signed URL smoke; full UI E2E still manual |

## Re-run automated staging smoke
```bash
node --env-file=.env scripts/live/provision-and-verify.mjs
pnpm test
pnpm typecheck
pnpm --filter admin build
```
