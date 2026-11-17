# Dynamic Link Rotator (M04)

## Objective
Route affiliate campaign traffic across admin-configured landing pages using Smooth Weighted Round Robin, global daily accepted-lead caps, and a tracked fallback.

## Approved decisions
- ADR-003 — weights and caps together
- ADR-004 — caps count successfully accepted CI4 leads only
- ADR-005 — caps are global per rotator/destination across affiliates
- ADR-006 — all regular destinations capped → configured fallback (tracked separately)
- ADR-007 — atomic, duplicate-safe counter reservation
- ADR-014 — redirect engine colocated as trusted server route (`/r/[slug]`)
- ADR-024 — Smooth Weighted Round Robin with persisted `current_weight`
- ADR-025 — unknown destination macros fail closed; values URL-encoded
- ADR-026 — local/CI uses `RotatorMemoryStore` when live Supabase is unavailable (extends ADR-019)

## Schema
| Table | Purpose |
|---|---|
| `rotators` | Name, unique slug, status, timezone, notes |
| `rotator_destinations` | Weight, optional daily_cap, fallback flag, SWRR current_weight, https URL |
| `rotator_destination_params` | Per-destination query mappings with approved macros |
| `rotator_campaigns` | Optional campaign associations |
| `rotator_clicks` | Unique click_id attribution per redirect |
| `rotator_daily_stats` | Global counters keyed by `(rotator_id, destination_id, business_date)` |
| `rotator_conversions` | Accepted/sold conversion ledger |
| `rotator_accepted_conversions` | M09.9 idempotent accepted-cap credits (extended with business_date) |

## Redirect flow
1. Public `GET /r/{slug}` (no admin session; middleware public path).
2. Load active rotator + destinations; compute business date in rotator timezone.
3. Exclude paused/capped regular destinations; SWRR among eligible.
4. If none eligible, use configured fallback; else controlled 503 unavailable.
5. Create unique `click_id`, render macros/params, persist click, 302 to https destination.
6. Open redirects blocked (https-only).

## Cap accounting
- Only `lead.accepted` increments regular destination counters.
- `lead.sold` / rejected / filtered do not increment accepted caps.
- Duplicate `(integration_id, external_lead_id)` or event ID is a no-op.
- Fallback destinations never receive regular-cap credit.
- SQL RPC `reserve_rotator_accepted_conversion` bumps `rotator_daily_stats` atomically; in-memory `RotatorCapLedger` mirrors semantics for tests.

## Admin surfaces
- `/rotators`, `/rotators/new`, `/rotators/[id]` — CRUD, pause/resume, destinations, analytics
- `GET/POST /api/rotators`, `GET/PATCH /api/rotators/[id]`, `POST /api/rotators/[id]/destinations`
- Permission: `rotators.manage` (admin/super_admin only; affiliates never configure rotators)

## Approved macros
`affiliate_id`, `campaign_id`, `rotator_id`, `click_id`, `subid`, `subid1`, `subid2`, `subid3`, `source`, `destination_id`, `landing_page_id`, `timestamp`

## Integration with M09
CI4 accepted events carrying `tracking.rotator_id` + `tracking.destination_id` + `tracking.click_id` invoke the extended reservation RPC / ingest side-effect. Sold events update sold analytics only.

## Security notes (M04.8)
- Destination URLs reuse landing-page `validateDestinationUrl` (https, no private/local hosts).
- Public redirects refuse non-https targets.
- Cap RPC uses transaction advisory locks and conditional counter updates to prevent overshoot.
- Non-UUID rotator/destination IDs are skipped (no uncapped stub path).
- `p_occurred_at` drives business-date so late accepted events retain original-day attribution.
