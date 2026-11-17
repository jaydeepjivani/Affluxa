# M08 — Analytics, Reporting & Audit

## Objective
Provide accurate platform, affiliate, campaign, rotator, postback, WhatsApp and finance reporting with auditable administration.

## Dependencies
M02-M07 data contracts; M09 event synchronization; metric definitions in docs/05_UI_METRICS.md.

## Scope and tasks

### M08.1 — Metric definitions and data reconciliation
**Description:** Finalize definitions, source-of-truth, timezone, currency and deduplication semantics for all dashboard metrics.

**Acceptance criteria:**
- Every metric has documented formula and source.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M08.2 — Admin dashboard
**Description:** Platform totals, trends, affiliate/campaign/lead/rotator/finance summaries and drilldowns permitted to admin.

**Acceptance criteria:**
- Totals reconcile to source records.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M08.3 — Affiliate aggregate reporting
**Description:** Own daily/weekly/monthly/all-time, campaign, landing page and sub-source reports without lead rows.

**Acceptance criteria:**
- RLS and API tests prove aggregate-only isolation.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M08.4 — Rotator and tracking reports
**Description:** Destination clicks, accepted/sold, caps, fallback, postback success/failure and conversion rates.

**Acceptance criteria:**
- Attribution and cap counts reconcile.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M08.5 — WhatsApp and finance reports
**Description:** Notification queue/delivery/failure and invoice/payment/payout summaries.

**Acceptance criteria:**
- Counts reconcile to operational logs and ledger.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M08.6 — Exports and scheduled reports
**Description:** CSV/XLSX exports with permission filtering, date/timezone/currency metadata; scheduled reports only if approved.

**Acceptance criteria:**
- Exports cannot bypass access rules or leak lead PII to affiliates.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M08.7 — Audit log explorer
**Description:** Search admin actions, actor, target, before/after summary, timestamp and correlation IDs.

**Acceptance criteria:**
- Sensitive values redacted; tamper resistance/retention documented.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M08.8 — Performance, reconciliation and closeout
**Description:** Indexes, aggregation strategy, large-range tests, retention and final reporting docs.

**Acceptance criteria:**
- Performance targets documented and reconciliations pass.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

## Module-level acceptance
- Every listed task is complete with evidence.
- No unresolved Critical/High findings; no unresolved Medium findings unless explicitly accepted and documented.
- Required CI checks and regression tests pass.
- Tracker and decision log are accurate.
- PR is ready for authorized merge; do not claim merged unless GitHub confirms it.
