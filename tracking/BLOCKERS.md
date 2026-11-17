# Blockers and Product Decisions

Record only genuine blockers requiring access, external dependency or product-owner decision.

| Date | Task | Blocker / decision | Evidence | Required action | Status |
|---|---|---|---|---|---|
| 2026-11-17 | M01.2+ | No Supabase project credentials in agent environment; no linked project in repo | `docs/baseline/SETUP_REPORT.md`; empty Supabase-related env; `environment-info` shows default image without project secrets | Provide staging Supabase URL + configure secrets via Cursor secret store (service role never in git) | Open — does not block M01.1 docs baseline |
