# Blockers and Product Decisions

Record only genuine blockers requiring access, external dependency or product-owner decision.

| Date | Task | Blocker / decision | Evidence | Required action | Status |
|---|---|---|---|---|---|
| 2026-11-17 | M01.2+ | No Supabase project credentials in agent environment; no linked project in repo | `docs/baseline/SETUP_REPORT.md`; empty Supabase-related env; `environment-info` shows default image without project secrets | Provide staging Supabase URL + configure secrets via Cursor secret store (service role never in git) | Open |
| 2026-11-17 | M01.2 | Local `supabase start` / live migration apply unavailable | CLI error: `docker: command not found (podman also not found)` | Install Docker in agent image or provide linked remote Supabase for `db push` | Open — migrations + static tests still ship; live apply deferred |
| 2026-11-17 | M09 | Live Supabase-backed integration persistence unavailable in agent env | No project credentials/Docker; ADR-019 in-process store used for local/CI | Provide staging Supabase + set `AFFLUXA_CREDENTIAL_ENCRYPTION_KEY` and service role; wire runtime to service-role repository | Open — schema/migrations + ingest engine tested in-memory |
| 2026-11-17 | M03 | Live lead/postback table persistence & Auth E2E for `/leads` unavailable | Same Docker/Supabase credential blocker; admin services use runtime stores (ADR-019/020) | Apply M03 migrations on staging; verify admin lead/postback RLS with real identities | Open — schema + unit/static tests ship |
| 2026-11-17 | M05 | Live affiliate Auth/RLS/E2E and password change against Supabase unavailable | No project credentials/Docker; portal uses runtime store + RPC-first with memory fallback | Provide staging Supabase; apply M05 migrations; verify Bearer auth + RLS with real affiliate identities | Open — schema/BFF/unit tests ship |
| 2026-11-17 | M06 | Live WhatsApp settings/queue persistence and GREEN-API E2E unavailable | No project credentials/Docker; ADR-032 in-memory store used for local/CI | Provide staging Supabase + GREEN-API sandbox; apply M06 migrations; schedule worker ticks | Open — schema/worker/unit tests ship |
| 2026-11-17 | M07 | Live invoice persistence, RLS E2E, and private storage signed URLs unavailable | No project credentials/Docker; ADR-037 memory store + hydrate fallback used for local/CI | Provide staging Supabase; apply M07 migration; provision private invoices bucket + signed URL policy | Open — schema/finance/unit tests ship |
