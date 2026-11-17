# AFFLUXA Implementation Tracker

Update this file in every task PR. It is the canonical progress record.

Statuses: NOT STARTED | IN PROGRESS | BLOCKED | IN REVIEW | MERGED | CLOSED

| Module | Status | Owner | Notes |
|---|---|---|---|
| M01 Foundation & System Configuration | NOT STARTED | | |
| M02 Admin Management | NOT STARTED | | |
| M03 Lead & Tracking Management | NOT STARTED | | |
| M04 Dynamic Link Rotator | NOT STARTED | | |
| M05 Affiliate Portal | NOT STARTED | | |
| M06 WhatsApp Notification System | NOT STARTED | | |
| M07 Invoice & Payment Management | NOT STARTED | | |
| M08 Analytics, Reporting & Audit | NOT STARTED | | |
| M09 Lead Ingestion API & CI4 Integration | NOT STARTED | | |

## Tasks
### M01
- [ ] M01.1 Repository/environment setup
- [ ] M01.2 Supabase schema/migrations/types
- [ ] M01.3 Auth/profiles/roles
- [ ] M01.4 RLS/tenant isolation
- [ ] M01.5 Shared API conventions
- [ ] M01.6 Settings schema/API
- [ ] M01.7 Branding UI/assets
- [ ] M01.8 Locale/timezone/currency/maintenance
- [ ] M01.9 Settings audit

### M02
- [ ] M02.1 Affiliates
- [ ] M02.2 Campaigns
- [ ] M02.3 Affiliate-campaign assignments
- [ ] M02.4 Landing pages
- [ ] M02.5 Parameter/external ID mapping

### M03
- [ ] M03.1 Lead schema/dynamic fields
- [ ] M03.2 Admin lead list/detail
- [ ] M03.3 Status/payout history
- [ ] M03.4 Tracking links/attribution
- [ ] M03.5 Postback config/macros
- [ ] M03.6 Postback worker/retries/logs

### M04
- [ ] M04.1 Rotator/destination CRUD
- [ ] M04.2 Macros/parameter mapping
- [ ] M04.3 Weighted selection
- [ ] M04.4 Global cap/atomic reservation
- [ ] M04.5 Redirect/click attribution
- [ ] M04.6 Fallback/inactive behavior
- [ ] M04.7 Conversion idempotency/CI4
- [ ] M04.8 Analytics/concurrency tests

### M05
- [ ] M05.1 Portal shell/profile/permissions
- [ ] M05.2 Aggregate dashboard
- [ ] M05.3 Campaign/links
- [ ] M05.4 Own postbacks
- [ ] M05.5 Notification preferences
- [ ] M05.6 Invoice/payment views
- [ ] M05.7 Privacy tests

### M06
- [ ] M06.1 GREEN-API setup/test
- [ ] M06.2 Templates/macros
- [ ] M06.3 Affiliate opt-in/admin override
- [ ] M06.4 Sold event queue/dedupe
- [ ] M06.5 Worker/retries/callbacks
- [ ] M06.6 Logs/analytics

### M07
- [ ] M07.1 Finance schema/rules
- [ ] M07.2 Monthly invoice generation
- [ ] M07.3 Admin review/payment
- [ ] M07.4 Private document storage
- [ ] M07.5 Affiliate invoice views
- [ ] M07.6 Reconciliation/audit

### M08
- [ ] M08.1 Metric dictionary
- [ ] M08.2 Admin dashboard
- [ ] M08.3 Affiliate aggregates
- [ ] M08.4 Rotator/postback/WhatsApp reports
- [ ] M08.5 Finance exports
- [ ] M08.6 Audit explorer
- [ ] M08.7 Performance/load tests

### M09
- [ ] M09.1 Integration registry/credentials
- [ ] M09.2 HMAC/replay protection
- [ ] M09.3 API contracts/fixtures
- [ ] M09.4 Field mapping/validation
- [ ] M09.5 Lead ingestion/idempotency
- [ ] M09.6 Lifecycle sync/ordering
- [ ] M09.7 Logs/health/test endpoints
- [ ] M09.8 CI4 outbox/worker/retry
- [ ] M09.9 E2E testing/documentation

## Task record template
Task ID:
Title:
Status:
Branch:
PR:
Merge commit:
Tests:
Migration:
Closeout date:
Blockers/notes:
