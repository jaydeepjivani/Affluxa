# Blockers and Product Decisions

Record only genuine blockers requiring access, external dependency or product-owner decision.

| Date | Task | Blocker / decision | Evidence | Required action | Status |
|---|---|---|---|---|---|
| 2026-11-17 | M01.2+ | No Supabase project credentials in agent environment | Staging project `noehiymdvjjbgsnemaia` now injected via Cursor secrets; migrations applied 2026-11-18 | Keep secrets in Cursor secret store (never git) | **Resolved 2026-11-18** |
| 2026-11-17 | M01.2 | Local `supabase start` / live migration apply unavailable | Remote `db push` via IPv4 pooler succeeded (26 migrations including storage buckets) | Prefer remote pooler URL on IPv6-only agent networks | **Resolved 2026-11-18** |
| 2026-11-17 | M09 | Live Supabase-backed integration persistence unavailable | `SupabaseIntegrationStore` + `getIngestStore()` + admin create/key write-through | Optional: WhatsApp Node runtime beyond ingest RPCs | **Resolved 2026-11-18** — ingest/admin registry write-through live; ADR-019 fallback retained |
| 2026-11-17 | M03 | Live lead/postback Auth E2E for `/leads` unavailable | `listLeads`/`getLeadDetail` service-role DB-first with memory fallback | Optional: postback/tracking DB repos | **Resolved 2026-11-18** — lead list/detail read live `leads` when service-role configured |
| 2026-11-18 | M04 | Live rotator Node runtime unavailable | `supabase-rotator-repository` + admin/redirect write-through (ADR-046) | Optional: atomic SQL redirect RPC for multi-instance SWRR | **Resolved 2026-11-18** — CRUD + clicks + analytics DB path live; ADR-026 fallback retained |
| 2026-11-17 | M05 | Live affiliate Auth/RLS/E2E unavailable | Live admin + 2 affiliate identities provisioned; RLS scenarios A–D pass | Optional: password-change E2E against Auth | **Mostly resolved 2026-11-18** — see LIVE_VERIFICATION |
| 2026-11-17 | M06 | Live WhatsApp / GREEN-API E2E unavailable | Service-role WhatsApp repo + worker claim/update (ADR-047); GREEN-API authorized | Optional: real outbound send + webhook delivery E2E | **Resolved 2026-11-18** — queue/worker/settings live; ADR-032 fallback retained; outbound E2E optional |
| 2026-11-17 | M08 | Live reporting p95 measurement unavailable | M08 indexes applied; p95 not yet measured under load | Run reporting queries against staging and record p95 | Open — indexes live; measurement remaining |
| 2026-11-17 | M07 | Live invoice storage signed URLs unavailable | Storage buckets live; finance generate/review/pay write-through (ADR-048) | Optional: affiliate upload signed-URL UI smoke | **Resolved 2026-11-18** — mutations persist when service-role configured; ADR-037 fallback retained |
