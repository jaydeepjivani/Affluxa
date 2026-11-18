# Blockers and Product Decisions

Record only genuine blockers requiring access, external dependency or product-owner decision.

| Date | Task | Blocker / decision | Evidence | Required action | Status |
|---|---|---|---|---|---|
| 2026-11-17 | M01.2+ | No Supabase project credentials in agent environment | Staging project `noehiymdvjjbgsnemaia` now injected via Cursor secrets; migrations applied 2026-11-18 | Keep secrets in Cursor secret store (never git) | **Resolved 2026-11-18** |
| 2026-11-17 | M01.2 | Local `supabase start` / live migration apply unavailable | Remote `db push` via IPv4 pooler succeeded (26 migrations including storage buckets) | Prefer remote pooler URL on IPv6-only agent networks | **Resolved 2026-11-18** |
| 2026-11-17 | M09 | Live Supabase-backed integration persistence unavailable | Schema live; admin/ingest runtime still uses ADR-019 in-process store | Implement service-role IntegrationStore repository write-through | Open — schema live; repository wiring remaining |
| 2026-11-17 | M03 | Live lead/postback Auth E2E for `/leads` unavailable | Auth users + RLS smoke pass; lead admin UI still memory-first | Wire lead-service to service-role reads of `leads` | Open — Auth/RLS unblocked; UI store wiring remaining |
| 2026-11-17 | M05 | Live affiliate Auth/RLS/E2E unavailable | Live admin + 2 affiliate identities provisioned; RLS scenarios A–D pass | Optional: password-change E2E against Auth | **Mostly resolved 2026-11-18** — see LIVE_VERIFICATION |
| 2026-11-17 | M06 | Live WhatsApp / GREEN-API E2E unavailable | `getStateInstance=authorized` with staging secrets; runtime still ADR-032 memory store | Optional: outbound send + webhook delivery E2E | **Connection resolved 2026-11-18**; send/webhook E2E optional |
| 2026-11-17 | M08 | Live reporting p95 measurement unavailable | M08 indexes applied; p95 not yet measured under load | Run reporting queries against staging and record p95 | Open — indexes live; measurement remaining |
| 2026-11-17 | M07 | Live invoice storage signed URLs unavailable | `invoices-private` + `branding-private` buckets + Storage RLS provisioned | Exercise affiliate upload via signed URL in UI smoke | **Storage resolved 2026-11-18**; finance mutation store still ADR-037 |
