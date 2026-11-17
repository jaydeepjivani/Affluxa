# M07 — Invoice & Payment Management

## Objective
Manage monthly affiliate settlement, invoice uploads, approvals and payment records.

## Dependencies
M01; M02 affiliates; authoritative payout data from M03/M09; M05 affiliate portal.

## Scope and tasks

### M07.1 — Financial data model and period rules
**Description:** Invoice, invoice document, payment and payout snapshot schema; timezone, currency, precision and rounding rules.

**Acceptance criteria:**
- Unique invoice references and auditable period calculations.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M07.2 — Monthly invoice generation
**Description:** Admin selects period/affiliates, previews approved amounts and generates invoice/statement records.

**Acceptance criteria:**
- Totals reconcile to authoritative payout ledger; duplicate period handling defined.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M07.3 — Affiliate invoice upload
**Description:** Private upload, file validation, size/type limits and owner-scoped access.

**Acceptance criteria:**
- Affiliate can upload only own invoice documents.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M07.4 — Admin review and approval
**Description:** View documents, approve/reject, record reason and audit actions.

**Acceptance criteria:**
- State transitions validated and auditable.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M07.5 — Payment status and history
**Description:** Update pending/processing/paid/failed status, payment date, note/reference and history.

**Acceptance criteria:**
- Affiliate sees own status only; changes audited.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M07.6 — Affiliate finance UI
**Description:** Invoice list/detail, period, amount, approved amount, upload status, payment status/date/note.

**Acceptance criteria:**
- No cross-affiliate financial access.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M07.7 — Reconciliation, security and closeout
**Description:** Reconcile invoice/payout totals, test rounding/period boundaries, private storage and docs.

**Acceptance criteria:**
- Financial acceptance tests pass; no unresolved discrepancy.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

## Module-level acceptance
- Every listed task is complete with evidence.
- No unresolved Critical/High findings; no unresolved Medium findings unless explicitly accepted and documented.
- Required CI checks and regression tests pass.
- Tracker and decision log are accurate.
- PR is ready for authorized merge; do not claim merged unless GitHub confirms it.
