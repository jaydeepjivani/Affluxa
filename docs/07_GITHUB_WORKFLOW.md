# GitHub Workflow

## Branches
`feat/M01.3-auth-roles`, `feat/M04.4-global-cap`, `fix/M09.6-event-ordering`, `docs/M09.9-integration-guide`.

## Commits
`feat(M04.3): implement weighted destination selection`
`fix(M09.6): prevent stale event regression`
`test(M04.4): cover concurrent cap reservation`

## PR title
`[M04.3] Implement weighted destination selection`

## PR body
- Task ID and roadmap link
- Summary and acceptance criteria
- Technical changes (app/database/API/security)
- Tests run and results
- Migrations/deployment/backfill/rollback
- Security/privacy notes
- Screenshots/API examples with secrets redacted
- Risks and follow-up IDs

## Merge policy
Required CI passes; review completed; no unresolved P0/P1; migration reviewed; docs/tracker updated. Follow repository branch protection and approval rules. After merge, use Closeout prompt. Merged is not the same as deployed.
