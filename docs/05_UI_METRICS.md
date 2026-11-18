# UI, Branding and Metric Definitions

## Admin navigation
Dashboard; Affiliates; Campaigns; Landing Pages; Leads; Link Rotators; Tracking Links; Postbacks; WhatsApp Notifications; Notification Logs; Invoices; Payments; Reports; Integrations; Platform Links; System Configuration; Audit Logs.

## Affiliate navigation
Dashboard; Postbacks; Links; Notifications; Invoices; Profile. No individual Leads menu and no lead row/detail endpoint.

## Branding configuration
System name, tagline, description, support contacts, website, copyright/footer text and links; primary/secondary/accent/background/text/sidebar/button/link colors; login/navigation/light/dark/email logos; favicon; default avatar; theme defaults; timezone, currency, date/number formats, language and maintenance mode. Include preview, publish, reset and history.

## Dashboard metric definitions
Canonical machine-readable catalog: `packages/shared/src/reporting-metrics.ts` (M08.1). Baseline narrative: `docs/baseline/ANALYTICS.md`.

- Leads sent: lead records attributed to affiliate/platform and counted once per canonical CI4 projection identity `(integration_id, external_lead_id)`.
- Accepted: CI4 accepted status (`accepted` or `sold`), deduplicated on projection.
- Sold: CI4 sold status, deduplicated.
- Filtered: CI4 filtered/rejected status according to configured status map.
- Payout: sum of sold payout amounts / authoritative payout ledger (not client input); currency from lead/invoice; settlement rounding half-up 2 dp (ADR-034).
- Daily/weekly/monthly/all-time: configured reporting timezone with calendar-day boundaries (`periodBounds`); weekly starts Monday (aligned with SQL `date_trunc('week')`).
- Sell rate: **sold / accepted**, null when accepted = 0.
- Landing-page performance: based on click/destination attribution; distinguish clicks, accepted and sold.
- Rotator clicks / accepted / sold / fallback / caps remaining: M04 analytics; accepted counts global caps once; fallback tracked separately.
- Postback success/failure/success rate: from `postback_logs.outcome` with idempotent attempts.
- WhatsApp queued/accepted/delivered/failed/dead-letter: queue + logs; API `accepted` ≠ delivered (ADR-033).
- Invoice/payment totals: from `affiliate_invoices` and payment status; paid amount uses `approved_amount ?? amount`.

## UX requirements
Responsive layouts, accessible labels, keyboard support on web, loading/error/empty states, pagination for large tables, clear date/time/currency formatting, confirmation for destructive actions and optimistic updates only where safe.

## Exports
Admin CSV exports include timezone/currency/period metadata. Affiliates may export own aggregates only. Scheduled reports are not enabled until explicitly approved.
