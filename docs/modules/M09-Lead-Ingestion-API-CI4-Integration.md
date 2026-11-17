# M09 — Lead Ingestion API & CI4 Integration

## Objective
Provide a secure, versioned server-to-server API for existing CI4 to synchronize lead snapshots and lifecycle events into AFFLUXA without affecting CI4's operational flow.

## Dependencies
M01 API/security foundation; coordinate canonical schema with M03 and click attribution with M04. Design contract early; complete before live reporting/rotator acceptance counters depend on it.

## Scope and tasks

### M09.1 — Integration registry and credential lifecycle
**Description:** Integration records, per-integration key IDs, secret storage/reference, permissions, activation, rotation and revocation.

**Acceptance criteria:**
- Secrets shown only once or not at all; revoked keys fail immediately.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M09.2 — Authentication and request protection
**Description:** HTTPS, HMAC signature/timestamp/request ID, replay protection, rate/size limits, IP allowlist option and safe errors.

**Acceptance criteria:**
- Valid signature accepted; tampered/stale/replayed request rejected.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M09.3 — Canonical payload and API endpoints
**Description:** Implement health, lead create/sync, lead patch and lifecycle event endpoints with versioned schemas.

**Acceptance criteria:**
- OpenAPI/contract docs and schema validation tests exist.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M09.4 — Configurable field and status mapping
**Description:** Map source JSON paths to canonical fields; types/defaults/required flags/status vocabulary; preserve dynamic fields JSONB.

**Acceptance criteria:**
- Unknown/invalid mapping fails safely; no protected-field override.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M09.5 — Lead upsert and projection persistence
**Description:** Persist external lead identity, campaign/affiliate, status, payout, tracking, dynamic fields and source metadata.

**Acceptance criteria:**
- Unique external identity; create/update behavior deterministic.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M09.6 — Idempotency, event ordering and history
**Description:** Unique event IDs, duplicate acknowledgment, event timestamps, received timestamps, status history and stale-event protection.

**Acceptance criteria:**
- Duplicate retries have no repeated side effects; out-of-order tests pass.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M09.7 — CI4 transactional outbox example and SDK guidance
**Description:** Document/implement CI4 outbox integration, worker retry/backoff, dead-letter handling and configuration examples.

**Acceptance criteria:**
- AFFLUXA outage does not block existing CI4 lead processing.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M09.8 — Request logs, monitoring and admin integration UI
**Description:** Request/response metadata, correlation IDs, redaction, success/failure/retry dashboard and mapping UI.

**Acceptance criteria:**
- Logs searchable and contain no secrets or unnecessary PII.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M09.9 — Rotator/WhatsApp downstream event integration
**Description:** Accepted event invokes atomic rotator cap accounting; sold event enqueues WhatsApp once; payout updates finance projection.

**Acceptance criteria:**
- Accepted counted once; sold does not increment cap; downstream effects idempotent.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M09.10 — End-to-end CI4 integration test and closeout
**Description:** Contract tests, CI4 example verification, failure simulation, security review, runbook and tracker closeout.

**Acceptance criteria:**
- End-to-end sync passes; original CI4 flow remains unchanged.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

## Module-level acceptance
- Every listed task is complete with evidence.
- No unresolved Critical/High findings; no unresolved Medium findings unless explicitly accepted and documented.
- Required CI checks and regression tests pass.
- Tracker and decision log are accurate.
- PR is ready for authorized merge; do not claim merged unless GitHub confirms it.
