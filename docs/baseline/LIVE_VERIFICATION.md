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

## What remains memory-first (ADR)
| Domain | ADR | Notes |
|---|---|---|
| Integration ingest / admin registry | ADR-019 | Schema live; process store still used for CRUD/ingest |
| Lead admin list/detail | ADR-019/020 | Prefer hydrate path next |
| Rotator redirect/caps runtime | ADR-026 | SQL RPCs exist; Node runtime still `RotatorMemoryStore` |
| WhatsApp queue/worker | ADR-032 | Connection live; runtime store still memory-first; outbound send E2E optional |
| Finance mutations | ADR-037 | Ledger hydrate from DB exists; invoice FSM still memory |
| Analytics aggregates | ADR-042 | Lead hydrate best-effort; otherwise memory stores |

## How to re-run
```bash
# Requires .env with URL, anon, service-role (and optional DATABASE_URL pooler)
node --env-file=.env scripts/live/provision-and-verify.mjs
# Evidence: docs/baseline/LIVE_VERIFICATION_EVIDENCE.json and /opt/cursor/artifacts/
```

Credentials for staged smoke users are written to gitignored `.env.live-users` only.

## Release gates
See `docs/baseline/RELEASE_GATES.md`.
