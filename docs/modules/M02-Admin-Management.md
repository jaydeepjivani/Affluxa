# M02 — Admin Management

## Objective
Allow authorized admins to manage affiliates, campaigns, landing pages, assignments and commercial configuration.

## Dependencies
M01 auth/RLS/UI foundation; coordinate lead and integration identifiers with M03/M09.

## Scope and tasks

### M02.1 — Affiliate administration
**Description:** Create/edit/activate/suspend affiliates; profile/company details; account invitation/reset; status and internal notes.

**Acceptance criteria:**
- Admin CRUD works; affiliate ownership and role checks enforced.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M02.2 — Campaign management
**Description:** Campaign name, vertical/category, status, payout configuration, currency, allowed regions, caps/availability metadata as required by existing business rules.

**Acceptance criteria:**
- Campaign lifecycle and validation covered by tests.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M02.3 — Landing page registry
**Description:** Manage approved landing page records, destination URLs, campaign association, status, labels and health metadata.

**Acceptance criteria:**
- Only authorized/validated destinations can be assigned.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M02.4 — Affiliate-campaign assignment
**Description:** Assign/unassign affiliates, define affiliate-specific payout/permissions where approved, activate links and record changes.

**Acceptance criteria:**
- Affiliate sees only active assigned campaigns; audit trail exists.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M02.5 — Campaign parameter configuration
**Description:** Define canonical tracking parameters, macro availability and mapping profiles for campaign destinations.

**Acceptance criteria:**
- Mappings validated; reserved/internal fields protected.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M02.6 — Admin management UX and audit
**Description:** Search/filter/pagination, detail screens, confirmations and audit for affiliate/campaign/landing page changes.

**Acceptance criteria:**
- Admin workflows usable and all sensitive edits audited.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

## Module-level acceptance
- Every listed task is complete with evidence.
- No unresolved Critical/High findings; no unresolved Medium findings unless explicitly accepted and documented.
- Required CI checks and regression tests pass.
- Tracker and decision log are accurate.
- PR is ready for authorized merge; do not claim merged unless GitHub confirms it.
