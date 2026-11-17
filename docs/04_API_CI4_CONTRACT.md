# CI4 -> AFFLUXA Lead Ingestion API Contract

This is the proposed contract. Implementers must align it with the existing CI4 schema and documented source-of-truth rules before deployment.

## Base URL
`https://api.<approved-domain>/v1/integration`

## Endpoints
- `GET /health` — authenticated connectivity check.
- `POST /leads` — create/synchronize a lead snapshot.
- `PATCH /leads/{external_lead_id}` — update mapped lead fields.
- `POST /lead-events` — submit lifecycle event (created, accepted, filtered, sold, payout_updated, corrected).
- `GET /requests/{request_id}` — optional restricted request status lookup.

## Authentication
Use HTTPS and a per-integration credential. Preferred hardened option: HMAC-SHA256 signature over raw request body plus timestamp and unique request ID, with key ID header. Reject stale timestamps and replayed request IDs. Bearer tokens may be used for initial development if stored hashed/secret-managed and rotated. Apply rate limits and optional IP allowlist. Never put credentials in URL/query parameters.

Example headers:
- `Content-Type: application/json`
- `X-Integration-Key: <key-id>`
- `X-Request-Timestamp: <unix-seconds>`
- `X-Request-Id: <unique-id>`
- `X-Signature: <hex-hmac-sha256>`
- `Idempotency-Key: <unique-event-id>`

## Lead snapshot example
```json
{
  "event_id": "evt_987654321",
  "event_type": "lead.created",
  "occurred_at": "2026-11-17T10:30:00+05:30",
  "lead": {
    "external_lead_id": "LEAD-100245",
    "campaign_id": "45",
    "affiliate_id": "1025",
    "status": "accepted",
    "region": "California",
    "country": "US",
    "payout": 25.00,
    "currency": "USD",
    "created_at": "2026-11-17T10:29:00+05:30",
    "accepted_at": "2026-11-17T10:30:00+05:30",
    "tracking": {
      "click_id": "clk_123456",
      "rotator_id": "ROT-001",
      "destination_id": "DEST-001",
      "landing_page_id": "LP-001",
      "subid": "source123",
      "subid1": "facebook",
      "subid2": "campaign_a",
      "subid3": "ad_01"
    },
    "fields": {
      "first_name": "Example",
      "email": "example@example.com",
      "custom_field": "value"
    },
    "metadata": {
      "source": "ci4-main"
    }
  }
}
```

## Required contract concepts
- `event_id`: unique per source event.
- `event_type`: controlled event vocabulary.
- `occurred_at`: source event timestamp with timezone.
- `external_lead_id`: stable CI4 lead identifier.
- `campaign_id`, `affiliate_id`: source identifiers resolved via configured mappings.
- `status`: mapped controlled status.
- `fields`: arbitrary campaign-specific object, stored as JSONB after validation.
- `tracking`: click/rotator/destination/sub-ID attribution.
- `payout`, `currency`: optional until known; updates must be auditable.

## Status/event behavior
- `lead.created`: upsert initial snapshot, do not double-create.
- `lead.status_changed`: update current projection and append immutable status event.
- `lead.accepted`: increment rotator accepted counter exactly once only if attributable and eligible for cap.
- `lead.sold`: update sold analytics and enqueue eligible WhatsApp notification once; do not increment accepted cap again.
- `lead.filtered`: store mapped filter status/reason for admin reporting.
- `lead.payout_updated`: update payout history and reporting.
- `lead.corrected`: controlled correction with audit and ordering protection.

## Idempotency and ordering
Unique `(integration_id, event_id)`; unique `(integration_id, external_lead_id)` for lead identity. Store event time and received time. Prevent stale events overwriting newer projections. Define tie-breaking and correction semantics. Duplicate event returns successful duplicate acknowledgment without repeating side effects.

## Responses
Created: HTTP 201 with internal ID, external ID and action.
Updated/duplicate: HTTP 200.
Validation: 400/422 with field-level safe details.
Unauthenticated/unauthorized: 401/403.
Unknown lead for PATCH: 404.
Conflict: 409.
Rate limited: 429.
Temporary service failure: 503; CI4 outbox retries.
Never expose SQL errors, secrets or PII in error responses.

## CI4 transactional outbox
1. Commit existing lead operation in CI4 as usual.
2. Write event to CI4 outbox in the same transaction where feasible.
3. Worker sends event to AFFLUXA.
4. Retry transient failures with exponential backoff and jitter.
5. Reuse event ID and idempotency key on retry.
6. Mark delivered only after valid acknowledgment.
7. Dead-letter repeated failures and expose operational alerting.
API outage must never roll back or block existing lead acceptance.

## Mapping configuration
Allow mapping of source JSON paths to canonical fields, type conversion, status mapping, defaults and required fields. Never permit a mapping to bypass authorization or write protected internal IDs. Dynamic `fields` remain JSONB; do not create SQL columns per campaign field.

## Rotator cap integration
Accepted event must carry original click_id, rotator_id and destination_id. Count only accepted lead events, once per lead/event according to approved semantics. Use atomic transaction/reservation to avoid global cap overshoot. Late events must retain original click attribution. A sold event must not count again.

## Security and operations
Per-integration secrets, HMAC/timestamp/replay protection, rate limits, request size limits, JSON schema validation, request logs with redaction, metrics, alerting, key rotation and revocation.
