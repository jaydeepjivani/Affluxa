# Live Supabase Verification (Staging)

**Project:** `noehiymdvjjbgsnemaia`  
**Date:** 2026-11-18  
**Branch tooling:** `scripts/live/provision-and-verify.mjs`

## What is live now
- All SQL migrations through `20261118120000_storage_buckets_and_policies.sql`
- Seed company rows + live Auth users (admin + two affiliates)
- Private Storage buckets: `branding-private`, `invoices-private` with Storage RLS
- Auth sign-in + RLS scenarios A–D from `supabase/tests/rls_cross_affiliate.sql`
- GREEN-API staging credentials; `getStateInstance` returns `authorized`
- GREEN-API `webhookUrl` + `webhookUrlToken` configured for `https://leads.adafftech.com/api/webhooks/green-api`

## Live repository wiring (ADR-045 / ADR-049)
- M09 ingest: `getIngestStore()` → `SupabaseIntegrationStore` (service-role) with ADR-019 memory fallback
- M09 admin registry/keys/mappings: service-role write-through when configured
- M03 lead list/detail: service-role DB-first reads of `leads` (+ history/filter logs)
- M03 postback configs/logs + tracking-link generations: service-role write-through when configured (ADR-049)

```bash
# Opt-in live ingest smoke (writes a tagged integration + lead row)
AFFLUXA_LIVE_STORE_TESTS=1 node scripts/live/smoke-m09-m03-ingest.mjs
# Opt-in live postback + tracking smoke
AFFLUXA_LIVE_STORE_TESTS=1 node scripts/live/smoke-postback-tracking.mjs
```

## What remains memory-first (ADR)
| Domain | ADR | Notes |
|---|---|---|
| Rotator redirect/caps runtime | ADR-026 | SQL RPCs exist; Node runtime still `RotatorMemoryStore` (parallel PR) |
| WhatsApp queue/worker | ADR-032 | Connection live; runtime store still memory-first (parallel PR); outbound send E2E optional |
| Finance mutations | ADR-037 | Ledger hydrate from DB exists; invoice FSM still memory (parallel PR) |
| Analytics aggregates | ADR-042 | Lead hydrate gated by service-role opt-in; otherwise memory stores |

## How to re-run
```bash
# Requires .env with URL, anon, service-role (and optional DATABASE_URL pooler)
node --env-file=.env scripts/live/provision-and-verify.mjs
# Evidence: docs/baseline/LIVE_VERIFICATION_EVIDENCE.json and /opt/cursor/artifacts/
```

Credentials for staged smoke users are written to gitignored `.env.live-users` only.

## Release gates
See `docs/baseline/RELEASE_GATES.md`.
