# AFFLUXA Implementation Tracker

Use statuses: Not Started, In Progress, Implemented, In Review, Changes Required, Review Passed, Ready to Merge, Merged, Closed, Blocked.

| Task | Module | Status | Dependencies | PR | Test evidence / notes |
|---|---|---|---|---|---|
| M01.1 — Repository discovery and technical baseline | M01 | Merged | See module specification | https://github.com/jaydeepjivani/Affluxa/pull/1 | Merged 2026-11-17; baseline docs + tests |
| M01.2 — Supabase environment and schema foundation | M01 | Merged | M01.1 | https://github.com/jaydeepjivani/Affluxa/pull/2 | Merged 2026-11-17; live apply still needs Docker/credentials in ops |
| M01.3 — Authentication and session lifecycle | M01 | Merged | M01.2 | https://github.com/jaydeepjivani/Affluxa/pull/4 | Merged 2026-11-17; live Auth E2E still needs Supabase credentials |
| M01.4 — Roles, permissions and RLS foundation | M01 | Merged | M01.3 | https://github.com/jaydeepjivani/Affluxa/pull/5 | Merged 2026-11-17; live multi-identity RLS still pending credentials |
| M01.5 — System configuration data model and APIs | M01 | Merged | M01.4 | https://github.com/jaydeepjivani/Affluxa/pull/6 | Merged 2026-11-17; live settings API still pending credentials |
| M01.6 — Branding assets and theme engine | M01 | Merged | M01.5 | https://github.com/jaydeepjivani/Affluxa/pull/7 | Merged 2026-11-17; live storage upload still pending credentials |
| M01.7 — Global layout and reusable UI foundation | M01 | Merged | M01.6 | https://github.com/jaydeepjivani/Affluxa/pull/8 | Merged 2026-11-17; admin shell/UI foundation on main |
| M01.8 — Foundation security and closeout | M01 | Merged | M01.7 | https://github.com/jaydeepjivani/Affluxa/pull/9 | Merged 2026-11-17; live verification blocker remains ops-side |
| M02.1 — Affiliate administration | M02 | Merged | M01 auth/RLS/UI foundation | https://github.com/jaydeepjivani/Affluxa/pull/11 | Merged 2026-11-17; live Auth/DB still blocked |
| M02.2 — Campaign management | M02 | Merged | M01 foundation | https://github.com/jaydeepjivani/Affluxa/pull/12 | Merged 2026-11-17; affiliate campaign read deferred to M02.4 |
| M02.3 — Landing page registry | M02 | Merged | M02.2 campaigns | https://github.com/jaydeepjivani/Affluxa/pull/13 | Merged 2026-11-17; URL validation + admin CRUD |
| M02.4 — Affiliate-campaign assignment | M02 | Merged | M02.2 + affiliate_companies | https://github.com/jaydeepjivani/Affluxa/pull/15 | Merged 2026-11-17; active-assignment RLS + audited upsert |
| M02.5 — Campaign parameter configuration | M02 | Merged | M02.2/M02.3 | https://github.com/jaydeepjivani/Affluxa/pull/16 | Merged 2026-11-17; profiles/mappings + reserved key guards |
| M02.6 — Admin management UX and audit | M02 | Merged | M02.1–M02.5 | https://github.com/jaydeepjivani/Affluxa/pull/17 | Merged 2026-11-17; pagination, confirmations, audit explorer |
| M03.1 — Canonical lead projection schema | M03 | Merged | M01/M02 + M09 leads schema | https://github.com/jaydeepjivani/Affluxa/pull/20 | Merged 2026-11-17; Indexes + filter logs; closeout M03.1 |
| M03.2 — Lead synchronization read model | M03 | Merged | M03.1 / M09 ingest | https://github.com/jaydeepjivani/Affluxa/pull/20 | Merged 2026-11-17; Admin filters + filter log append |
| M03.3 — Admin lead list and filters | M03 | Merged | M03.2 | https://github.com/jaydeepjivani/Affluxa/pull/20 | Merged 2026-11-17; `/leads` + `/api/leads`; no affiliate routes |
| M03.4 — Lead detail and dynamic fields | M03 | Merged | M03.3 | https://github.com/jaydeepjivani/Affluxa/pull/20 | Merged 2026-11-17; Detail UI; audited PII view |
| M03.5 — Tracking link generation | M03 | Merged | M02 campaigns/affiliates | https://github.com/jaydeepjivani/Affluxa/pull/20 | Merged 2026-11-17; Locked attribution (ADR-021) |
| M03.6 — Postback configuration and macros | M03 | Merged | M03.5 | https://github.com/jaydeepjivani/Affluxa/pull/20 | Merged 2026-11-17; SSRF-safe templates; secrets redacted |
| M03.7 — Postback dispatch and logs | M03 | Merged | M03.6 | https://github.com/jaydeepjivani/Affluxa/pull/20 | Merged 2026-11-17; Idempotent dispatch + searchable logs |
| M03.8 — Lead/tracking regression and closeout | M03 | Merged | M03.1–M03.7 | https://github.com/jaydeepjivani/Affluxa/pull/20 | Merged 2026-11-17; Review+closeout complete; live DB blocker open |
| M04.1 — Rotator data model and admin CRUD | M04 | Merged | M01/M02 landing pages | https://github.com/jaydeepjivani/Affluxa/pull/22 | Merged 2026-11-17; unique slug/weights/caps |
| M04.2 — Dynamic macro and parameter mapping | M04 | Merged | M04.1 | https://github.com/jaydeepjivani/Affluxa/pull/22 | Merged 2026-11-17; fail-closed macros |
| M04.3 — Redirect and click attribution engine | M04 | Merged | M04.1/M04.2 | https://github.com/jaydeepjivani/Affluxa/pull/22 | Merged 2026-11-17; `/r/[slug]` |
| M04.4 — Weighted rotation and eligibility | M04 | Merged | M04.3 | https://github.com/jaydeepjivani/Affluxa/pull/22 | Merged 2026-11-17; SWRR |
| M04.5 — Global accepted-lead cap accounting | M04 | Merged | M04.4 + M09 events | https://github.com/jaydeepjivani/Affluxa/pull/22 | Merged 2026-11-17; concurrency tested |
| M04.6 — Fallback behavior | M04 | Merged | M04.5 | https://github.com/jaydeepjivani/Affluxa/pull/22 | Merged 2026-11-17; no regular-cap credit |
| M04.7 — Rotator analytics and controls | M04 | Merged | M04.3–M04.6 | https://github.com/jaydeepjivani/Affluxa/pull/22 | Merged 2026-11-17; stats/pause-resume |
| M04.8 — Rotator security, load and closeout | M04 | Merged | M04.1–M04.7 | https://github.com/jaydeepjivani/Affluxa/pull/22 | Merged 2026-11-17; live DB blocker open |
| M05.1 — Affiliate application shell and navigation | M05 | Merged | M01/M02 | https://github.com/jaydeepjivani/Affluxa/pull/24 | Expo shell/routing; closeout M05.1 |
| M05.2 — Affiliate dashboard aggregates | M05 | Merged | M05.1 | https://github.com/jaydeepjivani/Affluxa/pull/24 | Aggregate-only metrics + RPC |
| M05.3 — Campaign links and rotator links | M05 | Merged | M05.1 + M03/M04 | https://github.com/jaydeepjivani/Affluxa/pull/24 | Own links; no rotator admin config |
| M05.4 — Affiliate postback screens | M05 | Merged | M05.1 + M03 | https://github.com/jaydeepjivani/Affluxa/pull/24 | Own postbacks; ADR-028 |
| M05.5 — Affiliate notifications settings | M05 | Merged | M05.1; M06 contract | https://github.com/jaydeepjivani/Affluxa/pull/24 | Admin suspension overrides |
| M05.6 — Invoices and payments screens | M05 | Merged | M05.1; M07 contract | https://github.com/jaydeepjivani/Affluxa/pull/24 | Owner/admin document access |
| M05.7 — Profile and security settings | M05 | Merged | M05.1 | https://github.com/jaydeepjivani/Affluxa/pull/24 | Read-only fields tamper-proof |
| M05.8 — Privacy, accessibility and closeout | M05 | Merged | M05.1–M05.7 | https://github.com/jaydeepjivani/Affluxa/pull/24 | Review+closeout complete; live Auth blocker open |
| M06.1 — GREEN-API configuration and secret handling | M06 | Merged | M01 secrets/config | https://github.com/jaydeepjivani/Affluxa/pull/26 | Encrypted token; connection test server-side |
| M06.2 — Affiliate WhatsApp preferences and verification | M06 | Merged | M05.5 prefs stub | https://github.com/jaydeepjivani/Affluxa/pull/26 | Admin suspension overrides; auditable |
| M06.3 — Template and macro management | M06 | Merged | M06.1 | https://github.com/jaydeepjivani/Affluxa/pull/26 | Versions + allow-list macros (ADR-031) |
| M06.4 — Notification rules and event ingestion | M06 | Merged | M06.2/M06.3 + M09.9 | https://github.com/jaydeepjivani/Affluxa/pull/26 | Eligible sold only; ingest enqueue idempotent |
| M06.5 — Queue, worker and retries | M06 | Merged | M06.4 | https://github.com/jaydeepjivani/Affluxa/pull/26 | Backoff + dead-letter + stale reclaim |
| M06.6 — GREEN-API send and delivery callbacks | M06 | Merged | M06.5 | https://github.com/jaydeepjivani/Affluxa/pull/26 | accepted≠delivered; webhook dedupe (ADR-033) |
| M06.7 — Admin notification logs and reporting | M06 | Merged | M06.5/M06.6 | https://github.com/jaydeepjivani/Affluxa/pull/26 | Redacted searchable logs |
| M06.8 — WhatsApp security and closeout | M06 | Merged | M06.1–M06.7 | https://github.com/jaydeepjivani/Affluxa/pull/26 | Review+closeout complete; live DB blocker open |
| M07.1 — Financial data model and period rules | M07 | Merged | M01/M02; M03/M09 payout ledger | https://github.com/jaydeepjivani/Affluxa/pull/27 | Merged 2026-11-17; unique refs + period TZ/rounding |
| M07.2 — Monthly invoice generation | M07 | Merged | M07.1 | https://github.com/jaydeepjivani/Affluxa/pull/27 | Merged 2026-11-17; ledger hydrate + duplicate/zero skip |
| M07.3 — Affiliate invoice upload | M07 | Merged | M07.1; M05.6 | https://github.com/jaydeepjivani/Affluxa/pull/27 | Merged 2026-11-17; owner-only; status-gated path trigger |
| M07.4 — Admin review and approval | M07 | Merged | M07.2/M07.3 | https://github.com/jaydeepjivani/Affluxa/pull/27 | Merged 2026-11-17; reconcile gate + audited transitions |
| M07.5 — Payment status and history | M07 | Merged | M07.4 | https://github.com/jaydeepjivani/Affluxa/pull/27 | Merged 2026-11-17; payment FSM + history |
| M07.6 — Affiliate finance UI | M07 | Merged | M07.3/M07.5; M05 | https://github.com/jaydeepjivani/Affluxa/pull/27 | Merged 2026-11-17; list/detail/upload isolation |
| M07.7 — Reconciliation, security and closeout | M07 | Merged | M07.1–M07.6 | https://github.com/jaydeepjivani/Affluxa/pull/27 | Merged 2026-11-17; live DB blocker remains open |
| M08.1 — Metric definitions and data reconciliation | M08 | Merged | M02–M07 contracts; M09 sync | https://github.com/jaydeepjivani/Affluxa/pull/29 | Merged 2026-11-18; Catalog + ADR-038 |
| M08.2 — Admin dashboard | M08 | Merged | M08.1 | https://github.com/jaydeepjivani/Affluxa/pull/29 | Merged 2026-11-18; Totals reconcile; `/dashboard` |
| M08.3 — Affiliate aggregate reporting | M08 | Merged | M08.1; M05.2 | https://github.com/jaydeepjivani/Affluxa/pull/29 | Merged 2026-11-18; Aggregate-only isolation tests |
| M08.4 — Rotator and tracking reports | M08 | Merged | M08.1; M03/M04 | https://github.com/jaydeepjivani/Affluxa/pull/29 | Merged 2026-11-18; Cap/click reconcile; platform rollup |
| M08.5 — WhatsApp and finance reports | M08 | Merged | M08.1; M06/M07 | https://github.com/jaydeepjivani/Affluxa/pull/29 | Merged 2026-11-18; Queue/ledger summaries reconcile |
| M08.6 — Exports and scheduled reports | M08 | Merged | M08.2–M08.5 | https://github.com/jaydeepjivani/Affluxa/pull/29 | Merged 2026-11-18; CSV only; scheduled off (ADR-040) |
| M08.7 — Audit log explorer | M08 | Merged | M02.6 audit base | https://github.com/jaydeepjivani/Affluxa/pull/29 | Merged 2026-11-18; Redaction + retention (ADR-041) |
| M08.8 — Performance, reconciliation and closeout | M08 | Merged | M08.1–M08.7 | https://github.com/jaydeepjivani/Affluxa/pull/29 | Merged 2026-11-18; live p95 deferred; indexes applied |
| M09.1 — Integration registry and credential lifecycle | M09 | Merged | M01 foundation | https://github.com/jaydeepjivani/Affluxa/pull/19 | Merged 2026-11-17; One-time secrets; registry UI/API |
| M09.2 — Authentication and request protection | M09 | Merged | M09.1 | https://github.com/jaydeepjivani/Affluxa/pull/19 | Merged 2026-11-17; HMAC/timestamp/replay/rate/size/IP |
| M09.3 — Canonical payload and API endpoints | M09 | Merged | M09.2 | https://github.com/jaydeepjivani/Affluxa/pull/19 | Merged 2026-11-17; OpenAPI + `/api/v1/integration/*` |
| M09.4 — Configurable field and status mapping | M09 | Merged | M09.3 | https://github.com/jaydeepjivani/Affluxa/pull/19 | Merged 2026-11-17; Protected targets blocked |
| M09.5 — Lead upsert and projection persistence | M09 | Merged | M09.4 | https://github.com/jaydeepjivani/Affluxa/pull/19 | Merged 2026-11-17; Unique external identity upsert |
| M09.6 — Idempotency, event ordering and history | M09 | Merged | M09.5 | https://github.com/jaydeepjivani/Affluxa/pull/19 | Merged 2026-11-17; Duplicate/out-of-order tests |
| M09.7 — CI4 transactional outbox example and SDK guidance | M09 | Merged | M09.6 | https://github.com/jaydeepjivani/Affluxa/pull/19 | Merged 2026-11-17; Non-blocking outage examples |
| M09.8 — Request logs, monitoring and admin integration UI | M09 | Merged | M09.7 | https://github.com/jaydeepjivani/Affluxa/pull/19 | Merged 2026-11-17; Redacted searchable logs |
| M09.9 — Rotator/WhatsApp downstream event integration | M09 | Merged | M09.8 | https://github.com/jaydeepjivani/Affluxa/pull/19 | Merged 2026-11-17; Accepted once; sold enqueue |
| M09.10 — End-to-end CI4 integration test and closeout | M09 | Merged | M09.1–M09.9 | https://github.com/jaydeepjivani/Affluxa/pull/19 | Merged 2026-11-17; Review+closeout; live DB now available |
