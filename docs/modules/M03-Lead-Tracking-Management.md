# M03 — Lead & Tracking Management

## Objective
Provide complete admin-only lead visibility and manage tracking links/postbacks while CI4 remains operational authority.

## Dependencies
M01; M02 campaign/affiliate identifiers; M09 event schema and synchronization contract. M09 implementation must be available before live synchronized lead views.

## Scope and tasks

### M03.1 — Canonical lead projection schema
**Description:** Define synchronized lead projection, dynamic JSONB fields, attribution, payout/currency, source integration and external ID constraints.

**Acceptance criteria:**
- Schema supports variable campaign fields; external lead identity unique per integration.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M03.2 — Lead synchronization read model
**Description:** Consume/store synchronized lead snapshots/events and maintain current projection plus immutable status history.

**Acceptance criteria:**
- Duplicate/out-of-order events handled; CI4 remains source of truth.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M03.3 — Admin lead list and filters
**Description:** Search by external/internal ID, campaign, affiliate, status, region, date and relevant tracking values; pagination/export permissions.

**Acceptance criteria:**
- Admin can find records; no affiliate endpoint exposes rows.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M03.4 — Lead detail and dynamic fields
**Description:** Show complete authorized lead fields, tracking, source metadata, status history, filter reason and payout history.

**Acceptance criteria:**
- Dynamic keys render safely; PII access is permissioned and audited.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M03.5 — Tracking link generation
**Description:** Generate campaign/affiliate links with stable affiliate/campaign identifiers, click ID and sub-ID support.

**Acceptance criteria:**
- Links preserve attribution and cannot be tampered into another affiliate.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M03.6 — Postback configuration and macros
**Description:** Manage postback URL, allowed macros, parameter mapping, firing events and safe URL validation.

**Acceptance criteria:**
- SSRF/open redirect protections; secrets redacted.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M03.7 — Postback dispatch and logs
**Description:** Dispatch postbacks asynchronously where possible; record request/response, latency, retry and error payout mapping.

**Acceptance criteria:**
- Retries idempotent; logs searchable; no duplicate unintended firing.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M03.8 — Lead/tracking regression and closeout
**Description:** Verify status/payout/postback semantics against CI4 and close documentation/tracker.

**Acceptance criteria:**
- Existing CI4 lead flow unchanged; acceptance tests pass.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

## Module-level acceptance
- Every listed task is complete with evidence.
- No unresolved Critical/High findings; no unresolved Medium findings unless explicitly accepted and documented.
- Required CI checks and regression tests pass.
- Tracker and decision log are accurate.
- PR is ready for authorized merge; do not claim merged unless GitHub confirms it.
