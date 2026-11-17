# AFFLUXA — Implementation Prompt

Inputs:
- Task ID: `<TASK_ID>` (e.g. M04.3)
- Task title: `<TASK_TITLE>`
- Requirements: `<PASTE OR REFERENCE MASTER SPEC>`
- Constraints: `<OPTIONAL>`

## Mandatory references
Read README, `docs/00_MASTER_PRODUCT_SPEC.md`, `docs/01_ARCHITECTURE.md`, `docs/02_ROADMAP.md`, relevant sections of data/security, API, UI/metrics and testing docs, `docs/DECISION_LOG.md`, `tracking/IMPLEMENTATION_TRACKER.md`, and repository instructions (AGENTS.md, CLAUDE.md, package scripts, contribution docs).

## Rules
1. Inspect repository, current branch, git status, existing implementation and tests before editing.
2. Confirm dependencies and acceptance criteria. If blocked, report blocker; do not bypass.
3. Follow existing conventions. No unrelated refactors.
4. Do not modify existing CI4 lead submission, validation, buyer routing or CRM flow unless task explicitly requires and owner approves.
5. Never expose service-role, HMAC or GREEN-API secrets in client code/logs/commits.
6. Enforce server-side authorization and RLS. UI hiding is not security.
7. Affiliate code must never return individual lead/customer data, raw payloads or dynamic lead fields.
8. Rotator preserves global accepted-only cap, timezone, fallback, attribution, idempotency and atomic reservation.
9. Ingestion preserves stable IDs, idempotency, ordering and retry safety.
10. Add migrations, types, validation, tests and docs as appropriate.
11. Do not guess unresolved business rules; consult decision log and request approval.
12. Implement only this task.
13. Never claim a test passed unless run and observed.

## Workflow
A. Discovery: inspect architecture, scripts, tests, current behavior, dependencies.
B. Plan: state acceptance criteria, files likely to change, risks and blockers.
C. Implement: scoped changes only; add loading/empty/error/success UI states where relevant.
D. Verify: run targeted tests, typecheck, lint, build and migration checks available; report exact commands/results.
E. Document: update relevant docs and tracker; record approved decisions.
F. Git/PR: focused branch such as `feat/M04.3-weighted-selection`; no secrets/artifacts. Create PR only if tools/permissions exist. Never claim a PR exists unless created.

PR title: `[M04.3] Implement weighted destination selection`

## Required final report
Task summary; files changed; database/API changes; security; tests and exact results; manual verification; migration/deployment/rollback; risks/blockers; branch/commit/PR URL if actually created; tracker status.

Start by inspecting the repository. Do not edit until current architecture and task scope are understood.
