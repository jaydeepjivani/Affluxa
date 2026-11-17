# M04 — Dynamic Link Rotator

## Objective
Route affiliate campaign traffic across admin-configured landing pages using weighted distribution and global daily accepted-lead caps.

## Dependencies
M01; M02 campaigns/landing pages; M03/M09 click and accepted event attribution. Design API/click contract before implementation.

## Scope and tasks

### M04.1 — Rotator data model and admin CRUD
**Description:** Rotator name/slug/status/timezone, destinations, weights, optional daily cap, fallback, campaign assignments and audit.

**Acceptance criteria:**
- Constraints enforce valid weights/caps and unique slug.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M04.2 — Dynamic macro and parameter mapping
**Description:** Support approved macros such as affiliate_id, campaign_id, rotator_id, click_id, subid/subid1-3, source, destination_id, landing_page_id, timestamp and configured mappings.

**Acceptance criteria:**
- Unknown macros rejected or explicitly handled; values URL-encoded.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M04.3 — Redirect and click attribution engine
**Description:** Resolve affiliate/campaign link, create unique click ID, select eligible destination, persist attribution and issue safe redirect.

**Acceptance criteria:**
- Destination selection deterministic/testable; tracking survives redirect.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M04.4 — Weighted rotation and eligibility
**Description:** Implement Smooth Weighted Round Robin or documented equivalent; exclude paused/capped destinations and normalize remaining weights.

**Acceptance criteria:**
- Distribution approximates configured weights under load; ineligible destinations never selected.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M04.5 — Global accepted-lead cap accounting
**Description:** Count only accepted CI4 leads; global per rotator/destination across affiliates; atomic reservation/increment; idempotent event handling; timezone business date.

**Acceptance criteria:**
- Concurrency tests show no cap overshoot; rejected/sold duplicate events do not increment.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M04.6 — Fallback behavior
**Description:** When all regular destinations capped, send traffic to configured fallback; track separately; controlled unavailable response if fallback unusable.

**Acceptance criteria:**
- Fallback receives no regular-cap credit and attribution is preserved.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M04.7 — Rotator analytics and controls
**Description:** Admin analytics for clicks, accepted/sold, conversion rate, actual distribution, caps remaining, fallback traffic; pause/resume/health controls.

**Acceptance criteria:**
- Stats reconcile with click/conversion events and timezone.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M04.8 — Rotator security, load and closeout
**Description:** Validate destination URLs, prevent open redirects, load/concurrency tests, audit, docs and closeout.

**Acceptance criteria:**
- No high/critical findings; CI4 callback and affiliate link integration verified.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

## Module-level acceptance
- Every listed task is complete with evidence.
- No unresolved Critical/High findings; no unresolved Medium findings unless explicitly accepted and documented.
- Required CI checks and regression tests pass.
- Tracker and decision log are accurate.
- PR is ready for authorized merge; do not claim merged unless GitHub confirms it.
