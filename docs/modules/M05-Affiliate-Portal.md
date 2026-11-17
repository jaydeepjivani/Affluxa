# M05 — Affiliate Portal

## Objective
Deliver a secure affiliate experience for aggregate performance, own campaign links, postbacks, notifications preferences, invoices and profile.

## Dependencies
M01; M02 affiliate/campaign assignments; M03 tracking/postback read APIs; M04 rotator links; M06/M07 contracts as available.

## Scope and tasks

### M05.1 — Affiliate application shell and navigation
**Description:** Expo app structure, authenticated routing, responsive layouts and navigation: Dashboard, Postbacks, Links, Notifications, Invoices, Profile.

**Acceptance criteria:**
- Only authorized affiliate routes accessible.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M05.2 — Affiliate dashboard aggregates
**Description:** Daily/weekly/monthly/all-time, sent/accepted/sold/filtered, payout, sell rate, campaign/landing page/sub-source charts.

**Acceptance criteria:**
- Metrics documented, timezone-aware and aggregate-only.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M05.3 — Campaign links and rotator links
**Description:** List assigned active campaigns, generated affiliate-specific links, macros/sub-ID guidance and copy/share actions.

**Acceptance criteria:**
- Only own assigned links; no rotator admin configuration exposed.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M05.4 — Affiliate postback screens
**Description:** Own postback settings where permitted, delivery history and response/payout mapping visibility.

**Acceptance criteria:**
- Cannot inspect or modify other affiliates' postbacks.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M05.5 — Affiliate notifications settings
**Description:** Enable/disable own WhatsApp preference, edit number, verification state and own limited delivery history.

**Acceptance criteria:**
- Admin suspension overrides affiliate preference.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M05.6 — Invoices and payments screens
**Description:** Own invoice periods, amounts, upload flow, approval/payment statuses, dates and notes.

**Acceptance criteria:**
- Private document access limited to owner/admin.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M05.7 — Profile and security settings
**Description:** Change password/display name; company name, email and address read-only.

**Acceptance criteria:**
- Read-only fields cannot be changed through API tampering.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M05.8 — Privacy, accessibility and closeout
**Description:** RLS/API tests, verify no individual lead data or dynamic lead fields in app, usability and docs.

**Acceptance criteria:**
- No lead detail endpoints or data leakage; all tests pass.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

## Module-level acceptance
- Every listed task is complete with evidence.
- No unresolved Critical/High findings; no unresolved Medium findings unless explicitly accepted and documented.
- Required CI checks and regression tests pass.
- Tracker and decision log are accurate.
- PR is ready for authorized merge; do not claim merged unless GitHub confirms it.
