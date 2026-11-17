# GitHub Development Workflow

## Branches
Use repository conventions. Suggested: `feature/M04-task-name`, `fix/M04-task-name`, `docs/M04-task-name`.

## PR policy
One focused task per PR unless module documentation explicitly groups inseparable work. PR must include task ID, scope, migration notes, API changes, security considerations, tests and acceptance checklist.

## Review
Review full diff independently. Findings must include severity, file/line, impact, reproduction/evidence and required remediation. Fix actionable findings and repeat review. Do not fabricate approvals or resolve conversations without actual GitHub state.

## Merge and closeout
AI may prepare a PR and closeout, but must not merge unless explicitly authorized. Module closeout requires merged status only if repository policy defines merge as prerequisite; otherwise mark implementation/review complete and merge pending. Keep task status distinct: Not Started, In Progress, Implemented, In Review, Changes Required, Review Passed, Ready to Merge, Merged, Closed, Blocked.

## Tracker
Every task must record owner/agent, branch, PR, test evidence, review findings, closeout date and blockers.
