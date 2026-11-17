# Testing, Release & Operations

## Test layers
Unit tests, Supabase/RLS integration tests, API contract tests, end-to-end tests, rotator concurrency tests, security tests and load tests.

## Mandatory scenarios
### Privacy
Affiliate A cannot read Affiliate B data. Affiliate cannot read leads, dynamic fields, customer PII or raw integration payloads. Affiliate cannot change payout, assignments, rotator or system settings. No service-role/provider secrets in client bundles.

### Ingestion
Duplicate event, duplicate external lead, invalid signature, replay, transient outage/retry, permanent error/dead letter, out-of-order event, mapping version change, unknown affiliate/campaign and payload limits.

### Rotator
Weighted distribution; capped destination excluded; remaining weights normalize; all capped fallback; timezone reset; shared global cap; concurrent hard cap; duplicate accepted event once; sold not counted twice; original click destination retained.

### WhatsApp
Sold event only; duplicate event once; opt-out; admin override; invalid number; timeout/retry; provider callback; provider outage does not block lead processing.

### Finance
Duplicate invoice blocked; period/timezone/rounding/currency correct; private document access; payment history/audit.

## Release checklist
Migrations reviewed; backup verified; env vars configured; secrets not committed; RLS tests pass; CI4 contract documented; outbox and queue monitored; alerts configured; rollback documented; backfill plan reviewed; smoke tests pass.

## Monitoring
Ingestion rate/errors/latency; oldest outbox event; dead-letter count; redirect latency/cap contention; conversion conflicts; WhatsApp queue age/failure/delivery; postback failures; invoice failures; DB performance; auth anomalies.

## Incident principles
CI4 lead acceptance continues if AFFLUXA is down. Do not manually change counters without audit/reconciliation. Replays reuse event IDs. Reconcile CI4/AFFLUXA after incidents. Record incident impact, fix and regression tests.
