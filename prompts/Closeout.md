# AFFLUXA — Task Closeout Prompt

Inputs: task `<TASK_ID>`, PR `<PR_URL>`, merge commit `<HASH>`, review outcome, follow-ups.

Read master spec, roadmap, decision log, tracker, relevant module docs and actual merged diff/CI.

## Procedure
1. Verify PR is actually merged. If not, do not close task.
2. Verify merge commit and CI.
3. Compare shipped behavior with acceptance criteria.
4. Mark only this task CLOSED in tracker; update module status only if all module tasks complete.
5. Update docs/contracts/examples to match shipped behavior.
6. Record migrations, env variable names (never values), deployment and rollback.
7. Record monitoring, operational handoff, limitations and follow-up tasks.
8. Ensure no debug code, test secrets or unrelated untracked files remain.
9. Distinguish merged from deployed.

## Required report
Task/title; PR and merge commit; delivered functionality; files/schema/API changed; tests/CI; migration/deployment; required env variable names; monitoring; rollback; limitations/follow-ups; tracker updates; next dependency-ready task.
