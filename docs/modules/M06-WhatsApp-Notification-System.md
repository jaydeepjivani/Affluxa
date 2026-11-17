# M06 — WhatsApp Notification System

## Objective
Send asynchronous GREEN-API WhatsApp notifications to opted-in affiliates, initially for sold leads, with admin templates and delivery logs.

## Dependencies
M01 secrets/config foundation; M02 affiliates; M09/M03 lead sold event; M05 affiliate preference UI may be coordinated.

## Scope and tasks

### M06.1 — GREEN-API configuration and secret handling
**Description:** Admin connection settings, instance ID, API token/secret reference, connection/test status and secure server-side storage.

**Acceptance criteria:**
- Secrets never returned to clients/logs; connection test is server-side.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M06.2 — Affiliate WhatsApp preferences and verification
**Description:** Store opt-in, phone number, verification status, admin suspension/override and event preferences.

**Acceptance criteria:**
- Admin disable/suspension takes precedence; consent state auditable.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M06.3 — Template and macro management
**Description:** Create/edit/activate templates, macro registry, preview, test send and unknown macro validation.

**Acceptance criteria:**
- Template versions auditable; rendered message safe and validated.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M06.4 — Notification rules and event ingestion
**Description:** Configure sold-lead trigger, recipient, campaign eligibility, once-per-event dedupe and opt-in checks.

**Acceptance criteria:**
- Only eligible sold event creates a notification.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M06.5 — Queue, worker and retries
**Description:** Asynchronous queue, exponential retry, max attempts, dead-letter handling and idempotency.

**Acceptance criteria:**
- Provider outage never blocks CI4 lead flow; no duplicate sends on retry.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M06.6 — GREEN-API send and delivery callbacks
**Description:** Send text, persist provider message ID, process authenticated status callbacks where supported; distinguish accepted/sent/delivered/read/failed.

**Acceptance criteria:**
- API acceptance not mislabeled as delivery; callbacks deduplicated.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M06.7 — Admin notification logs and reporting
**Description:** Search by affiliate/number/event/template/status/date; view redacted request/response and retry history.

**Acceptance criteria:**
- Access restricted; sensitive data redacted.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M06.8 — WhatsApp security and closeout
**Description:** Consent, provider terms, retention, webhook security, tests and documentation.

**Acceptance criteria:**
- No secrets/PII leakage; end-to-end tests pass.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

## Module-level acceptance
- Every listed task is complete with evidence.
- No unresolved Critical/High findings; no unresolved Medium findings unless explicitly accepted and documented.
- Required CI checks and regression tests pass.
- Tracker and decision log are accurate.
- PR is ready for authorized merge; do not claim merged unless GitHub confirms it.
