# AFFLUXA Master Product Specification

## 1. Product objective
Build a secure, customizable affiliate performance and lead distribution platform. Admins operate affiliates, campaigns, leads, tracking, rotators, WhatsApp notifications, invoices and reports. Affiliates see only their own permitted performance summaries, campaign links, postback information, notification preferences and invoices.

## 2. Applications and technology
- Admin: Next.js web application.
- Affiliate: React Native with Expo; web support only if explicitly included in the implementation plan.
- Database/auth/storage: Supabase PostgreSQL, Supabase Auth and Supabase Storage.
- Existing operational lead engine: CodeIgniter 4 (CI4).
- Integration API: server-side versioned API, hosted in an appropriate trusted backend runtime.
- WhatsApp: GREEN-API, called only server-side.
- Optional Redis only when measured volume justifies it.

## 3. Roles
### Super Admin / Admin
Manage system configuration, users, affiliates, campaigns, landing pages, leads, tracking, rotators, integrations, WhatsApp, invoices, payments, reports and audit logs. Enforce least privilege and record sensitive administrative actions.

### Affiliate
Access own dashboard aggregates, assigned campaigns and tracking links, own postback settings/logs as permitted, own WhatsApp preferences/history as permitted, own invoices/payments and editable display name/password. Company name, email and company address are read-only. Affiliate must not access individual lead records, customer information, dynamic lead fields, other affiliates' data, global rotator configuration, API credentials, templates or admin logs.

## 4. Affiliate dashboard
Show daily, weekly, monthly and all-time performance; leads sent; accepted leads; sold leads; filtered leads; payout; sell rate; daily trend charts; campaign-wise and landing-page-wise performance; and sub-source performance where available. Clearly define each metric and use consistent timezone/currency rules. Do not expose row-level lead data.

## 5. Admin lead management
Admin can search/filter and inspect complete lead records, dynamic fields, status history, campaign/affiliate attribution, payout, buyer/distribution information where present, tracking attribution, filter reasons and postback outcomes. Lead data is synchronized from CI4; CI4 remains authoritative for operational lead processing.

## 6. Campaigns, landing pages and tracking
Admin manages campaigns, vertical/category, status, payouts, affiliate assignments, approved landing pages and parameter mapping. Affiliate tracking links are generated per affiliate/campaign and preserve affiliate ID, campaign ID, click ID and sub-IDs through redirect and lead submission.

## 7. Postbacks
Support affiliate-configured postback URLs where authorized, dynamic macros and parameter mappings, firing rules, success/error response capture, retry policy, delivery history and payout mapping visibility. Protect secrets and prevent SSRF/open-redirect abuse through strict URL validation and controlled egress.

## 8. Dynamic Link Rotator — approved decisions
- Admin creates a named rotator with multiple destination URLs.
- Each destination has a configurable weight and optional daily accepted-lead cap.
- Weights and caps can be used together.
- Rotation uses a documented weighted algorithm such as Smooth Weighted Round Robin among eligible destinations.
- Capped/inactive destinations are excluded; remaining weights are normalized.
- Daily cap scope is **global per rotator/destination**, shared by every affiliate using that rotator.
- Cap metric is **successfully accepted leads in CI4**, not clicks, rejected leads or sold leads.
- Each redirect receives a unique click ID and records the selected destination.
- CI4 accepted event must be attributed to the original click/destination and counted exactly once.
- Counter reservation/increment must be atomic and concurrency-safe. Avoid overshoot by reserving capacity as part of the acceptance workflow or using an equivalent transactional protocol.
- Daily reset follows rotator timezone/business date.
- When all regular destinations are capped, redirect to the configured fallback. Fallback traffic is tracked separately and does not silently consume regular destination capacity.
- If fallback is missing/unavailable, return a controlled unavailable response.
- Preserve approved tracking parameters and URL-encode macro values.
- Validate destinations against admin-approved URL rules; never allow arbitrary unsafe redirect targets.

## 9. WhatsApp notifications
Affiliate can enable/disable notifications and manage their WhatsApp number, subject to verification and admin controls. Admin manages GREEN-API credentials, affiliate eligibility/suspension, event rules, templates, macro library, preview/test, queue, retries and logs. Initial event is sold lead. Send asynchronously. A GREEN-API API acceptance response is not proof of delivery; use provider status callbacks/webhooks where available. Deduplicate by event/notification key. Do not block lead processing.

## 10. Invoices and payments
Admin generates monthly invoices/settlement records, controls invoice period/ID/amount/status, reviews affiliate uploads, approves/rejects, records payment status/date/note and history. Affiliates view and upload their own invoice documents and see own statuses. Private storage, authorization and audit are mandatory. Define whether generated statement and uploaded invoice are separate artifacts.

## 11. System configuration / white-label branding
Admin configures system name, tagline, description, support email/phone, website URL, copyright/footer text, footer links, primary/secondary/accent/background/text/sidebar/button/link colors, login logo, navigation logo, light/dark logos, favicon, email logo, default profile image, theme defaults, timezone, currency, date/number format, language and maintenance mode. Include preview, save/publish, reset-to-default and change history. Web assets can update dynamically; native launcher icons may require a new app build. Branding must not alter authorization or business rules.

## 12. Lead ingestion API / CI4 integration
CI4 sends authenticated server-to-server events to AFFLUXA. Support lead create/sync, updates and lifecycle events; configurable field mapping; dynamic fields as JSONB; external lead ID; campaign/affiliate attribution; payout/currency; tracking/click/rotator/destination attribution; event ID, event type and occurred-at timestamp. Use per-integration credentials, HTTPS, HMAC/timestamp/replay protection where feasible, rate limits, idempotency, event ordering protection, request logs and retry-safe responses. CI4 uses a transactional outbox; AFFLUXA API failure must not interrupt existing lead acceptance. CI4 remains source of truth for existing lead business operations.

## 13. Security, privacy and compliance
RLS for affiliate data isolation; server-side authorization; service secrets server-side; private invoice storage; audit sensitive actions; validate input and uploaded files; rate-limit APIs; protect against injection, XSS, CSRF where applicable, IDOR and SSRF. Minimize PII, apply retention rules and do not put customer data in affiliate views or WhatsApp messages unless explicitly authorized.

## 14. Non-functional requirements
Reliability, observable logs, idempotent integrations, migrations with rollback strategy, automated tests, accessible/responsive UI, pagination/filtering for large datasets, timezone-aware analytics, documented environment variables, backup/recovery plan and deployment runbooks.

## 15. Out of scope unless separately approved
Replacing CI4 lead processing; exposing individual leads to affiliates; arbitrary affiliate-controlled destination URLs; client-side use of privileged credentials; automatic PR merge/deployment without explicit authorization.
