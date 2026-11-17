# M03 Independent PR Review — Findings & Resolutions

PR: https://github.com/jaydeepjivani/Affluxa/pull/20  
Branch: `cursor/m03-lead-tracking-management-df9f`  
Review date: 2026-11-17 (Asia/Calcutta)

| Severity | Finding | Resolution |
|---|---|---|
| High | Postback dispatch fetched macro-rendered URLs without re-checking SSRF/private hosts; macros in hostname could bypass write-time validation; redirects followed by default | Reject hostname macros in templates; `assertSafePostbackRequestUrl` at plan time; `redirect: 'error'` on fetch; regression tests |
| Medium | `lead_filter_logs` / runtime filter log store never populated on `lead.filtered` | `IntegrationIngestStore.appendFilterLog`; Memory store + applyDownstream wiring; admin detail reads ingest filter logs |
| Low | Compatibility view `lead_projections_canonical` lacked explicit revoke | `REVOKE ALL … FROM PUBLIC, anon, authenticated` |
| Informational | Live Supabase persistence still environmental (ADR-019) | Documented in BLOCKERS / closeout; not a code defect |

No unresolved Critical/High/Medium findings remain after fixes.
