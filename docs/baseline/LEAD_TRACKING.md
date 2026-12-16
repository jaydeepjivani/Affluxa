# Lead & Tracking Management (M03)

## Authority
- CI4 remains the operational source of truth for lead acceptance (ADR-001 / ADR-010).
- AFFLUXA stores a synchronized projection in `public.leads` (introduced in M09; extended in M03).
- Affiliates never receive individual lead rows, customer fields or dynamic JSONB (ADR-002 / ADR-017).

## Canonical schema
| Table | Purpose |
|---|---|
| `leads` | Current projection: status, payout, tracking JSONB, dynamic `fields` JSONB, external identity `(integration_id, external_lead_id)` |
| `lead_status_history` | Immutable status transitions keyed by integration event |
| `lead_payout_history` | Immutable payout updates |
| `lead_filter_logs` | Immutable filter reasons (M03.1) |
| `lead_projections` | Legacy M01.4 stub — do not write new code against it |
| `lead_projections_canonical` | Compatibility view over `leads` |

Admin search indexes cover external ID, region/country, occurred-at, and GIN on `fields`/`tracking`.

## Sync read model
Ingest pipeline (`@affluxa/shared` integration-ingest) upserts projections with:
- Unique external lead identity per integration
- Unique event ID idempotency
- Out-of-order protection via `shouldApplyEvent`
- Side-effect stubs for rotator accepted caps and WhatsApp sold queue

Admin services read the projection for list/detail UIs. Live synchronized views require M09 credentials/persistence (see BLOCKERS).

## Admin APIs / pages
- `GET /api/leads` — filtered list (`leads.read`)
- `GET /api/leads/[id]` — detail + history; audits PII view (`leads.read`)
- `/leads`, `/leads/[id]` — admin UI
- Lead detail payout form (`leads.manage`) replaces `leads.payout`, appends `lead_payout_history`, stores `lead.payout_updated` on `integration_events`, writes `lead.payout.update` to `admin_audit_logs`, and fires partner postbacks
- No affiliate lead endpoints

## Tracking links (M03.5)
- `buildTrackingLink` locks `affiliate_id` / `campaign_id` / `click_id`
- Tamper extras cannot override affiliate identity
- Generations audited in `tracking_link_generations` (+ runtime store in local/CI)
- `GET/POST /api/tracking-links`, `/tracking-links`

## Postbacks (M03.6 / M03.7)
- HTTPS-only URL templates with private-host / secret-query rejection
- Macros URL-encoded; secrets stored server-side and never returned after write
- Dispatch logs use unique idempotency keys; successful event short-circuits retries
- `GET/POST /api/postbacks`, `PATCH /api/postbacks/[id]`, `GET /api/postbacks/logs`, `POST /api/postbacks/dispatch`
- `/postbacks` admin UI

## Permissions
| Permission | Admin | Affiliate |
|---|---|---|
| `leads.read` | yes | **no** |
| `leads.manage` | yes (payout correction, tracking, postbacks) | **no** |
