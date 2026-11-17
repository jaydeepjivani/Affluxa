# Affiliate–Campaign Assignment (M02.4)

## Capabilities
Admins (`campaigns.manage`) assign/unassign affiliates to campaigns with optional payout overrides and a permissions JSON bag (reserved keys blocked).

## Affiliate visibility
- Affiliates can `SELECT` only their own **active** `affiliate_campaigns` rows.
- Affiliates can `SELECT` campaign metadata only for campaigns with an active assignment.
- Inactive assignment history is admin-visible only via client APIs.

## Audit
`affiliate_campaign.assign` / `affiliate_campaign.unassign` written to `admin_audit_logs`.

## UI
`/assignments`, `/assignments/new`
