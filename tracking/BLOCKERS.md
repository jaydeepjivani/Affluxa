# Blockers and Product Decisions

Record only genuine blockers requiring access, external dependency or product-owner decision.

| Date | Task | Blocker / decision | Evidence | Required action | Status |
|---|---|---|---|---|---|
| 2026-11-17 | M01.2+ | No Supabase project credentials in agent environment | Staging project `noehiymdvjjbgsnemaia` now injected via Cursor secrets; migrations applied 2026-11-18 | Keep secrets in Cursor secret store (never git) | **Resolved 2026-11-18** |
| 2026-11-17 | M01.2 | Local `supabase start` / live migration apply unavailable | Remote `db push` via IPv4 pooler succeeded (26 migrations including storage buckets) | Prefer remote pooler URL on IPv6-only agent networks | **Resolved 2026-11-18** |
| 2026-11-17 | M09 | Live Supabase-backed integration persistence unavailable | `SupabaseIntegrationStore` + `getIngestStore()` + admin create/key write-through | Optional: rotator/WhatsApp Node runtime beyond ingest RPCs | **Resolved 2026-11-18** — ingest/admin registry write-through live; ADR-019 fallback retained |
| 2026-11-17 | M03 | Live lead/postback Auth E2E for `/leads` unavailable | Lead list/detail + postback/tracking service-role repos (ADR-049) | Optional: authenticated UI E2E | **Resolved 2026-11-18** — leads + postback configs/logs + tracking generations persist when service-role configured |
| 2026-11-17 | M05 | Live affiliate Auth/RLS/E2E unavailable | Live admin + 2 affiliate identities provisioned; RLS scenarios A–D pass | Optional: password-change E2E against Auth | **Mostly resolved 2026-11-18** — see LIVE_VERIFICATION |
| 2026-11-17 | M06 | Live WhatsApp / GREEN-API E2E unavailable | `getStateInstance=authorized` with staging secrets; runtime still ADR-032 memory store | Optional: outbound send + webhook delivery E2E | **Connection resolved 2026-11-18**; send/webhook E2E optional |
| 2026-11-17 | M08 | Live reporting p95 measurement unavailable | Measured staging p95 under current volume (all targets pass); evidence `docs/baseline/M08_REPORTING_P95_EVIDENCE.json` | Optional: synthetic load / larger dataset re-measure | **Resolved 2026-11-18** — indexes present; admin/affiliate/audit p95 below targets |
| 2026-11-17 | M07 | Live invoice storage signed URLs unavailable | `invoices-private` + `branding-private` buckets + Storage RLS provisioned | Exercise affiliate upload via signed URL in UI smoke | **Storage resolved 2026-11-18**; finance mutation store still ADR-037 |
