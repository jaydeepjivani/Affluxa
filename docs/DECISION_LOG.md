# Decision Log

| ID | Decision | Status |
|---|---|---|
| D-001 | Working product name AFFLUXA | Proposed; legal/domain check pending |
| D-002 | Admin: Next.js | Baseline |
| D-003 | Affiliate: React Native + Expo | Baseline; web requirement to confirm |
| D-004 | Supabase PostgreSQL/Auth/Storage | Baseline |
| D-005 | Existing CI4 remains operational lead engine | Confirmed baseline |
| D-006 | Affiliate portal excludes individual leads and dynamic lead fields | Confirmed |
| D-007 | Rotator cap counts successfully accepted leads | Confirmed |
| D-008 | Rotator cap global per destination across affiliates | Confirmed |
| D-009 | All regular destinations capped → fallback | Confirmed |
| D-010 | Daily reset uses rotator timezone | Baseline |
| D-011 | Sold event does not increment accepted cap again | Required |
| D-012 | GREEN-API for WhatsApp | Provider chosen; account/API setup to verify |
| D-013 | CI4 sends lead data to AFFLUXA through secure API | Confirmed |
| D-014 | CI4 transactional outbox and retry | Recommended |
| D-015 | Admin centrally controls branding | Confirmed |
| D-016 | Nine major development modules | Recommended |

## Open decisions
Confirm exact CI4 schema/status/payout meaning; mobile-only vs web; hosting/API runtime; currency/timezone; hard-cap reservation protocol; postback retry policy; invoice/tax workflow; GREEN-API webhook/account setup; data retention/PII policy; single operator vs multi-tenant.
Do not silently guess. Record approved decisions with date, owner, context and consequences.
