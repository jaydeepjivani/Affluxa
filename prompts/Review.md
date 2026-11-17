# AFFLUXA — Pull Request Review Prompt

Inputs: PR `<PR_NUMBER_OR_URL>`, task `<TASK_ID>`, optional acceptance criteria.

Read README, master spec, architecture, roadmap, relevant data/security/API/UI/testing docs, decision log, tracker and repository instructions.

## Review process
1. Inspect actual PR diff, metadata, changed files, commits and CI. Do not rely on PR description alone.
2. Confirm scope matches task and has no unrelated changes.
3. Trace changes through callers, DB schema, RLS, API contracts and UI.
4. Run or inspect relevant tests and CI.
5. Check correctness, security, data loss, race conditions, idempotency, backwards compatibility, performance, accessibility and operations.
6. Review migrations for safety and rollback.
7. Verify docs/tracker.
8. Do not change code unless explicitly asked.

## Mandatory AFFLUXA checks
- No secrets in client bundles/logs.
- Server-side authorization and RLS tenant isolation.
- Affiliate cannot access individual leads, customer PII, dynamic fields or raw ingestion payloads.
- Private invoice storage and ownership checks.
- Safe redirect allowlist.
- HMAC raw-body consistency, timestamp tolerance, replay protection and constant-time comparison.
- CI4 lead acceptance not blocked by AFFLUXA.
- Transactional outbox, stable retry IDs, deduplication and dead-letter behavior.
- Rotator cap global per destination; accepted only; timezone correct; atomic under concurrency; fallback; attribution retained.
- Sold event does not increment accepted cap; WhatsApp deduplicated.
- Payout/currency/period definitions correct; duplicate invoice prevention.
- Affiliate metrics tenant-scoped.

Severity: P0 critical security/data loss/outage; P1 major functional/security defect; P2 important bug/incomplete requirement; P3 minor.

## Output
Verdict: APPROVE / REQUEST CHANGES / COMMENT.
Findings highest severity first, each with severity, exact file/line, impact, trigger/reproduction and recommended fix. Do not invent findings.
Acceptance checklist: scope, function, security/RLS, tests/CI, migrations, docs/tracker, regression.
List checks actually run and checks not run.
State merge safety and follow-ups. Do not merge/change PR state unless authorized.
