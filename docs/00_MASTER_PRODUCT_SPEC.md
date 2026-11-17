# AFFLUXA — Master Product Specification
Version 1.0 — implementation baseline

## Product architecture
- Admin web application: Next.js.
- Affiliate application: React Native + Expo; Expo Web optional.
- Database, authentication and storage: Supabase PostgreSQL/Auth/Storage.
- Existing lead engine: CodeIgniter 4 (CI4).
- Integration: secure, versioned AFFLUXA Lead Ingestion API.
- WhatsApp: GREEN-API through asynchronous server-side worker.

## M01 — Platform Foundation & System Configuration
- Supabase project, migrations, auth, profiles, admin/affiliate roles, permissions and RLS.
- Shared API conventions, validation, errors, logging and environment setup.
- Admin-configurable system name, tagline, description, support contacts, website URL.
- Primary, secondary, accent, background, text, sidebar, button and link colors; HEX input/color picker and preview.
- Login logo, navigation logo, light/dark logos, favicon, email logo, default avatar and mobile app icon asset.
- Footer text, copyright and configurable footer links.
- Layout branding for login/header/sidebar/footer and theme defaults.
- Timezone, currency, date/number format, language and maintenance mode.
- Preview, publish, reset and settings history/audit.
- Navigation labels may be branded, but authorization and essential navigation cannot be disabled through branding settings.
- Web favicon/branding may update dynamically; native launcher icon generally requires a new app build.

## M02 — Admin Management
### Affiliates
Create/edit/activate/suspend accounts; company name, email, address, display name; account access; campaign assignment; tracking configuration; notification eligibility. Protected company/account data is admin-controlled.
### Campaigns
Create/edit, name, vertical/category, status, description, payout/currency, affiliate assignment, parameter mappings, tracking configuration, landing-page/rotator assignment.
### Landing pages
Create/edit, name, destination URL, campaign association, status and approved host allowlist.

## M03 — Lead & Tracking Management
### Admin leads
Full individual lead records, dynamic fields, filtering/search, lead ID, date/time, campaign, affiliate, status, region, payout/currency, tracking data, status history, filtered reason, buyer routing information where available. Admin-only.
### Tracking links
Admin-managed campaign/affiliate links, click ID, affiliate/campaign IDs, sub-IDs, dynamic parameters, attribution and rotator-backed links. Affiliates can copy assigned links but cannot edit protected mappings.
### Postbacks
Affiliate postback configuration, macros, parameter mapping, event triggers, success/error response, HTTP status, retry and delivery logs. Affiliate sees only their own permitted settings/logs. Secrets masked.

## M04 — Dynamic Link Rotator
- Admin creates rotator with name, slug, description, timezone, status and fallback URL.
- Multiple destinations with URL, percentage weight, daily accepted-lead cap and parameter mapping.
- Percentage weighting and daily accepted-lead caps can be combined.
- Weighted selection; capped destinations excluded and remaining weights normalized.
- **Daily cap counts successfully accepted leads only.**
- **Cap scope is global per rotator destination across all affiliates/campaigns using that rotator.**
- Daily reset uses rotator timezone.
- When all normal destinations are capped, use configured fallback. Track fallback traffic separately; default fallback outside normal caps.
- If fallback unavailable, controlled unavailable response.
- Preserve affiliate, campaign, click ID, rotator ID, destination ID and sub-IDs.
- Store selected destination on click; later conversion retains original destination attribution.
- Accepted event counts once; sold event does not increment accepted count again.
- Idempotent conversion events.
- Atomic reservation/cap enforcement required; a delayed post-acceptance counter alone cannot guarantee a hard cap under concurrency. Define a synchronous reservation/check protocol with CI4 acceptance.
- Admin pause/resume, stats and audit. Affiliate sees only assigned generated link.

## M05 — Affiliate Portal
Navigation: Dashboard, Postbacks, Links, Notifications, Invoices, Profile. **No Leads menu and no individual lead/customer data or dynamic lead fields.**
Dashboard: daily/weekly/monthly/all-time aggregates; total sent, accepted, sold, filtered, payout, sell rate; daily trends; campaign-, landing-page- and sub-source performance.
Links: assigned campaigns, generated links, rotator links, approved tracking parameters and copy action.
Postbacks: own settings and own delivery history.
Notifications: enable/disable WhatsApp, manage number, verification workflow, own permitted history.
Invoices: invoice ID, period, total, approved amount, status, upload, payment status/date/note.
Profile: display name/password editable; company name/email/address read-only.

## M06 — WhatsApp Notification System
- GREEN-API credentials server-side only; connection status and test message.
- Affiliate opt-in/out and number; admin enable/disable/override.
- Admin-managed templates, dynamic macro library, preview/validation and event rules.
- Trigger qualifying sold-lead notifications.
- Async queue/outbox, deduplication, retries, rate control and provider status callback.
- Logs include affiliate, event, template/version, masked destination, provider ID, attempts, timestamps, status and error.
- WhatsApp failure never blocks lead processing.
- Verify current GREEN-API documentation and account constraints during implementation; do not invent provider endpoints.

## M07 — Invoice & Payment Management
Monthly invoice generation; unique invoice ID; period, affiliate, total/approved amount, currency and status; affiliate upload; admin approve/reject; payment status/date/note/history; private storage and validation; reconciliation with authoritative payout records; prevent duplicate invoice for same affiliate/period unless revision flow is explicit.

## M08 — Analytics, Reporting & Audit
Admin platform, affiliate, campaign, landing-page, rotator, destination, accepted/sold/filtered, payout, invoice/payment, postback and WhatsApp reports; exports; metric definitions; audit logs; indexed/paginated queries and aggregates as needed.

## M09 — Lead Ingestion API & CI4 Integration
- Versioned server-to-server API; integration credentials, scopes, activation/revocation, rate limits and optional IP allowlist.
- Prefer HMAC-SHA256 over exact raw body + timestamp + unique request ID; replay protection and constant-time comparison.
- Configurable field mapping, nested JSON paths, defaults, required flags, data types and status translation.
- Standard and legacy/custom payload support.
- Lead create/update and lifecycle event endpoints.
- Idempotency, event ordering, request logs, validation errors, retry and health/test endpoints.
- CI4 transactional outbox: commit CI4 lead first, write outbox in same transaction, send asynchronously with retry/backoff. AFFLUXA outage must not block CI4 acceptance.
- Preserve source integration ID and external lead ID; unique `(source_integration_id, external_lead_id)`.
- Preserve click/rotator/destination/campaign/affiliate/sub-ID attribution.
- Accepted event counts rotator cap once; sold event triggers WhatsApp once and does not count cap again.

## Admin navigation
Dashboard, Affiliates, Campaigns, Landing Pages, Leads, Link Rotators, Tracking Links, Postbacks, WhatsApp Notifications, Notification Logs, Invoices, Payments, Reports, Integrations, System Configuration, Audit Logs.

## Non-functional requirements
Default-deny security; RLS; no service-role keys in clients; server-side secrets; affiliate tenant isolation; pagination/indexing; idempotent event processing; UTC event storage with business timezone for reporting/caps; structured logs/correlation IDs; privacy/retention/backup policy; concurrency/retry/out-of-order tests; responsive accessible UI.

## Decisions requiring confirmation
Exact CI4 schema/statuses/payout semantics; mobile-only vs web affiliate app; hosting/API runtime; timezone/currency; hard-cap reservation protocol; postback retry rules; invoice/tax process; GREEN-API account/webhooks; retention/PII policy; single-operator vs multi-tenant.
