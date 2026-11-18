# Affiliate Portal (M05)

## Objective
Secure Expo-native affiliate experience for **aggregate-only** performance, own links, postbacks, notification preferences, invoices and profile — without individual lead or customer data (ADR-002 / ADR-017). Affiliates never SELECT lead tables.

## Architecture
- **Client:** `apps/affiliate` Expo-native app structure (`app.json`, route registry, shell, screens). Expo web remains out of scope (ADR-015).
- **BFF:** Trusted Next.js routes under `apps/admin/src/app/api/affiliate/*`.
- **Auth:** `requireAffiliateSession()` / `requireAffiliatePermission()` — active `affiliate` role with `affiliate_id`; admins rejected.
- **Identity:** Server always derives `affiliate_id` from the session. Client-supplied affiliate IDs are ignored or rejected.
- **Runtime store:** In-process portal store for local/CI when live Supabase is unavailable (extends ADR-019).

## Navigation
Dashboard · Postbacks · Links · Notifications · Invoices · Profile. No Leads menu and no lead detail endpoints.

## Metrics (M05.2)
| Metric | Definition |
|---|---|
| Sent | Lead projections attributed to the affiliate (all statuses counted once) |
| Accepted | Status `accepted` or `sold` |
| Sold | Status `sold` |
| Filtered | Status `filtered` or `rejected` |
| Payout | Sum of sold payout amounts |
| Sell rate | `sold / accepted` (null when accepted = 0) |
| Periods | `daily` / `weekly` / `monthly` / `all_time` in configured reporting timezone |

Aggregates are computed via `aggregateAffiliateMetrics` (shared) and `affiliate_dashboard_aggregates` (SECURITY DEFINER RPC). Responses must never include `fields`, customer PII, or lead row arrays.

## Links (M05.3)
- Active assigned campaigns only.
- Tracking links use `buildTrackingLink` with locked attribution (ADR-021).
- Rotator links expose public `/r/{slug}` URLs only — no weights, caps, destinations, or admin configuration.

## Postbacks (M05.4 / ADR-028)
Affiliates may manage **own** postback configs and read own redacted delivery logs. Cross-affiliate inspect/modify is forbidden. Secrets are never returned after write (ADR-022).

## Notifications (M05.5)
Preference stub table `affiliate_notification_settings`. Admin `admin_suspended` always overrides affiliate opt-in (`effectiveWhatsAppOptIn`). Full GREEN-API verification/delivery remains M06.

## Invoices (M05.6)
Stub tables `affiliate_invoices` / `affiliate_invoice_documents`. Owner or admin document access only. Generation/approval/payment ledger remains M07.

## Profile (M05.7)
Editable: `display_name` (+ Auth password change when credentials available). Read-only: email, company name/legal name/email/address/status, role. API rejects tamper attempts on read-only fields.

## Privacy / RLS
- Affiliates never SELECT lead tables directly.
- Own-row RLS on tracking link generations, postback configs/logs, notification settings, invoices/documents.
- `secret_encrypted` SELECT revoked from `authenticated` (ADR-022 / F1).
- Rotator admin tables are not affiliate-readable; `list_affiliate_rotator_links()` returns id/name/slug/status/campaign_id only.
- Notification INSERT forces `verification_status=unverified` for non-admins.
- Automated privacy tests: `tests/security/m05-affiliate-privacy.test.js`.

## API surface
| Method | Path | Permission |
|---|---|---|
| GET | `/api/affiliate/dashboard` | `affiliate.dashboard.read` |
| GET/POST | `/api/affiliate/links` | `affiliate.links.read` / `generate` |
| GET/POST | `/api/affiliate/postbacks` | `affiliate.postbacks.*` |
| PATCH | `/api/affiliate/postbacks/[id]` | `affiliate.postbacks.manage_self` |
| GET | `/api/affiliate/postbacks/logs` | `affiliate.postbacks.read` |
| GET/PUT | `/api/affiliate/notifications` | `affiliate.notifications.manage_self` |
| GET/POST | `/api/affiliate/invoices` | `affiliate.invoices.*` |
| GET/PUT | `/api/affiliate/profile` | `affiliate.profile.update_self` |

## Testing
```bash
pnpm --filter @affluxa/shared test
pnpm --filter affiliate test
pnpm --filter admin test
node --test tests/migrations/m05-affiliate-portal.test.js tests/security/m05-affiliate-privacy.test.js
```

## Live blockers
Live Auth/RLS/E2E and migration apply still require Supabase credentials/Docker (`tracking/BLOCKERS.md`).
