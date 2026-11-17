# Copy/Paste Prompts

## Start one task
Read @prompts/Implementation.md and all mandatory references. Implement task `<TASK_ID>` — `<TASK_TITLE>` only. Follow @docs/02_ROADMAP.md dependencies. Inspect repository before editing. Do not change unrelated functionality or existing CI4 lead flow. Test, update docs/tracker and prepare focused PR.

## Review PR
Read @prompts/Review.md and mandatory references. Review PR `<PR_NUMBER>` for task `<TASK_ID>`. Inspect actual diff and checks. Prioritize security, RLS/privacy, data integrity, idempotency, concurrency, migrations and regressions. Return APPROVE, REQUEST CHANGES or COMMENT with file/line findings. Do not modify or merge.

## Closeout
Read @prompts/Closeout.md. Close task `<TASK_ID>` from merged PR `<PR_NUMBER>`. Verify merge and CI, update tracker/docs, record migrations/env names/rollback/limitations, recommend next dependency-ready task. Do not close if not merged.

## Start a module
Read @prompts/Phase-Kickoff.md and @docs/02_ROADMAP.md. We are starting `<MODULE_ID>`. Inspect repo and report task sequence, dependencies, completion state, blockers and first task. Work one task/PR at a time.

## Continue next task
Read tracker and roadmap. Identify earliest dependency-ready task not started or unblocked. Explain why it is next, then implement only that task using Implementation prompt.

## Release audit
Read all AFFLUXA docs and tracker. Audit all nine modules for incomplete acceptance criteria, security/privacy gaps, migration risks, CI4 sync failures, rotator concurrency, finance reconciliation, monitoring and deployment blockers. Do not change code unless asked.
