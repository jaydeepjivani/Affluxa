# UI, Branding and Metric Definitions

## Admin navigation
Dashboard; Affiliates; Campaigns; Landing Pages; Leads; Link Rotators; Tracking Links; Postbacks; WhatsApp Notifications; Notification Logs; Invoices; Payments; Reports; Integrations; System Configuration; Audit Logs.

## Affiliate navigation
Dashboard; Postbacks; Links; Notifications; Invoices; Profile. No individual Leads menu and no lead row/detail endpoint.

## Branding configuration
System name, tagline, description, support contacts, website, copyright/footer text and links; primary/secondary/accent/background/text/sidebar/button/link colors; login/navigation/light/dark/email logos; favicon; default avatar; theme defaults; timezone, currency, date/number formats, language and maintenance mode. Include preview, publish, reset and history.

## Dashboard metric definitions
- Leads sent: lead records attributed to affiliate and sent/received according to the canonical CI4 event definition.
- Accepted: CI4 accepted status, deduplicated.
- Sold: CI4 sold status, deduplicated.
- Filtered: CI4 filtered/rejected status according to configured status map.
- Payout: authoritative affiliate payout ledger/current approved payout, not arbitrary client input.
- Daily/weekly/monthly/all-time: use configured reporting timezone and clearly defined date boundaries.
- Sell rate: document numerator/denominator (recommended sold / accepted, with zero-safe handling).
- Landing-page performance: based on reliable click/destination attribution; distinguish clicks, accepted and sold.

## UX requirements
Responsive layouts, accessible labels, keyboard support on web, loading/error/empty states, pagination for large tables, clear date/time/currency formatting, confirmation for destructive actions and optimistic updates only where safe.
