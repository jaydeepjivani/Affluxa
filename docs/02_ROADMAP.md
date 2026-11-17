# AFFLUXA Roadmap and Implementation Order

## Module order
Recommended dependency order:
1. M01 Foundation & System Configuration
2. M02 Admin Management
3. M09 Lead Ingestion API & CI4 Integration (design/contract early; complete before live lead reporting)
4. M03 Lead & Tracking Management
5. M04 Dynamic Link Rotator
6. M05 Affiliate Portal
7. M06 WhatsApp Notification System
8. M07 Invoice & Payment Management
9. M08 Analytics, Reporting & Audit

M09 is listed last by ID to preserve the approved module catalog, but its API contract and event model must be designed during M01/M02 and implemented before M03 depends on synchronized leads. M03 and M09 must coordinate shared schema and status semantics.

## Execution rules
- One task per focused PR by default.
- A module command `Mxx` means execute its tasks in dependency order, sequentially, until complete or blocked.
- A task command `Mxx.n` means execute only that task.
- Never mark tasks complete based on code presence alone; require tests/evidence and review.
- PR merge remains human-controlled unless repository policy explicitly authorizes it.
- Update tracker after implementation, review and closeout.
- If task dependencies are incomplete, report and resolve only if in scope and safe.

## Milestones
- Foundation usable with auth, roles, RLS and dynamic branding.
- Admin can configure affiliates, campaigns and landing pages.
- CI4 can securely synchronize lead events without blocking its existing flow.
- Admin can manage complete lead/tracking data.
- Rotator can enforce global accepted-lead caps with fallback.
- Affiliate portal exposes only permitted aggregate data.
- WhatsApp notifications operate asynchronously with delivery logs.
- Invoice/payment lifecycle is auditable.
- Analytics and operational audit are complete.

## Release gates
1. Security/RLS gate.
2. CI4 backward-compatibility and outbox gate.
3. Rotator concurrency/idempotency gate.
4. WhatsApp async/deduplication gate.
5. Financial reconciliation gate.
6. End-to-end acceptance and operational readiness gate.
