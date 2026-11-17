# Campaign Management (M02.2)

## Capabilities
Authorized admins (`campaigns.manage`) can create and update campaigns with:
- name, vertical, category
- status lifecycle: `draft → active ↔ paused → archived` (archived terminal)
- payout amount/currency/model (`CPL`, `CPA`, `RevShare`, `fixed`)
- daily/total caps and availability notes
- allowed regions (ISO-3166 alpha-2)
- optional external CI4 campaign ID and schedule window

## Authorization
- Admin-only RLS on `campaigns` in M02.2.
- Affiliate read of assigned campaigns is deferred to M02.4.
- Mutations require `campaigns.manage` and write `admin_audit_logs`.

## Validation
Shared `validateCampaignWrite` / `canTransitionCampaignStatus` in `@affluxa/shared`.
Currency uses 3-letter codes; payout amounts use `numeric(12,2)` (precision open item retained in DECISION_LOG).

## UI
`/campaigns`, `/campaigns/new`, `/campaigns/[id]`
