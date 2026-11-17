# UI Structure & Metric Dictionary

## Affiliate dashboard metrics
Define with product owner and map to CI4 semantics:
- Leads Sent: unique leads under agreed sent definition.
- Accepted Leads: unique leads accepted under canonical status.
- Sold Leads: unique leads marked sold.
- Filtered Leads: unique leads filtered/rejected.
- Total Payout: sum of affiliate payable amount; distinguish pending/approved/paid.
- Sell Rate: sold / accepted; handle zero denominator.
- Daily/weekly/monthly use configured reporting timezone and documented week start.
- All-time starts at earliest synchronized data coverage.

## Affiliate graphs
Daily/weekly/monthly trends, campaign performance, landing-page performance, sub-source performance, aggregate statuses and payout. No lead IDs, names, email, phone, address or dynamic lead fields.

## Admin lead detail
May display internal/external IDs, timestamps, affiliate/campaign, status/history, region, payout/currency/history, tracking/click/rotator/destination attribution, dynamic fields, integration source/sync status and authorized postback details.

## Rotator admin
List: name, slug, mode, status, destinations, cap utilization, fallback. Editor: timezone, destinations, URL, weight, daily accepted cap, macros, fallback. Clearly label cap GLOBAL across affiliates/campaigns. Analytics: clicks, accepted, remaining cap, fallback and destination performance.

## WhatsApp admin
Connection settings, test message, templates, macros, event rules, affiliate opt-in/override, queue and delivery logs.

## Finance
Admin generation/review/approval/payment updates; affiliate invoice ID, period, total/approved amount, status, upload and payment details.

## System configuration
General, Branding & Colors, Logos & Assets, Layout & Footer, Regional Settings, Maintenance and History.
