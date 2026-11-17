# Admin Management UX and Audit (M02.6)

## UX
- Search/filter on campaigns, landing pages, assignments, parameters, audit logs
- Pagination helpers (`parsePageParams`, `paginateArray`, `rangeOffset`)
- Campaign list pagination + previous/next controls
- Confirm dialogs for archive campaign and unassign actions

## Audit explorer
- `/audit-logs` and `GET /api/audit-logs` require `audit.read`
- Filter by resource type / free-text; paginated
- Timestamps shown in Asia/Calcutta for operator readability

## Sensitive edit coverage (M02)
Affiliate/company, campaign, landing page, assignment, and parameter mutations write `admin_audit_logs`.
