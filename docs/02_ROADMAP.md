# Implementation Roadmap & Task Order

Implement one task per PR. Do not start dependent tasks early. Update the tracker for every task.

## Recommended dependency order
M01 → M02 → M09 foundation/API → M03 → M04 → M05 → M06/M07 → M08.
M03 and M09 data contracts must be designed together. M09 full mapping depends on affiliate/campaign reference strategy from M02.

## M01 — Foundation & System Configuration
- M01.1 Repository discovery, app/environment setup
- M01.2 Supabase schema/migration/type baseline
- M01.3 Auth, profiles, roles and permission primitives
- M01.4 RLS and tenant isolation tests
- M01.5 Shared API/error/logging conventions
- M01.6 System settings schema/API
- M01.7 Branding UI: colors, logos, favicon, footer, preview/publish
- M01.8 Locale/timezone/currency/maintenance settings
- M01.9 Settings audit history

## M02 — Admin Management
- M02.1 Affiliate CRUD/access/status
- M02.2 Campaign CRUD/payout/status
- M02.3 Affiliate-campaign assignments
- M02.4 Landing page CRUD and safe host allowlist
- M02.5 Parameter configuration/external ID mapping

## M09 — Lead Ingestion API & CI4
- M09.1 Integration registry and credential lifecycle
- M09.2 HMAC auth, timestamp/replay protection, rate limits
- M09.3 Versioned API schemas and fixtures
- M09.4 Field mapping and validation
- M09.5 Lead ingestion/upsert/idempotency
- M09.6 Lifecycle events, ordering and status mapping
- M09.7 Logs, health and test endpoints
- M09.8 CI4 transactional outbox, worker, retry/backoff/dead-letter
- M09.9 End-to-end sync and documentation

## M03 — Lead & Tracking
- M03.1 Lead schema, JSONB fields and status history
- M03.2 Admin lead list/detail/filtering
- M03.3 Status and payout history
- M03.4 Tracking links and attribution
- M03.5 Postback config/macros/mapping
- M03.6 Postback delivery/retry/logs

## M04 — Link Rotator
- M04.1 Rotator/destination CRUD
- M04.2 Macros and destination parameter mapping
- M04.3 Weighted selection/eligibility
- M04.4 Global daily cap, timezone and atomic reservation
- M04.5 Redirect, click IDs and attribution
- M04.6 Fallback/inactive behavior
- M04.7 Conversion idempotency and CI4 integration
- M04.8 Analytics and concurrency tests

## M05 — Affiliate Portal
- M05.1 Shell/navigation/profile/permissions
- M05.2 Aggregate dashboard
- M05.3 Campaign and tracking links
- M05.4 Own postback settings/logs
- M05.5 Notification preferences
- M05.6 Invoice/payment views
- M05.7 Privacy/RLS/API tests

## M06 — WhatsApp
- M06.1 GREEN-API configuration/connection test
- M06.2 Templates/macros/preview
- M06.3 Affiliate opt-in/admin override
- M06.4 Sold-event queue/deduplication
- M06.5 Worker/retry/provider callbacks
- M06.6 Logs and delivery analytics

## M07 — Invoices & Payments
- M07.1 Schema, period and currency rules
- M07.2 Monthly invoice generation/duplicate prevention
- M07.3 Admin review and payment updates
- M07.4 Private document storage
- M07.5 Affiliate invoice views
- M07.6 Reconciliation/audit tests

## M08 — Analytics, Reporting & Audit
- M08.1 Metric dictionary
- M08.2 Admin dashboard/aggregate views
- M08.3 Affiliate-scoped aggregates
- M08.4 Rotator/postback/WhatsApp reports
- M08.5 Finance reports/exports
- M08.6 Audit explorer/retention
- M08.7 Performance/load testing

## Release gates
A. Foundation: auth, roles, RLS, branding; no client secrets.
B. Integration: retries, duplicates, ordering; CI4 unaffected by outage.
C. Tracking: attribution and rotator concurrency/fallback proven.
D. Privacy: affiliate cannot retrieve individual leads through UI, API or direct DB.
E. Operations: WhatsApp, finance, audit, monitoring and reconciliation verified.
