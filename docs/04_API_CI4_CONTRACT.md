# Lead Ingestion API & CI4 Contract

Base URL example: `https://api.example.com/v1/integration` (replace after deployment).

## Endpoints
| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/leads` | Create/synchronize lead snapshot |
| PATCH | `/leads/{external_lead_id}` | Update lead |
| POST | `/lead-events` | Lifecycle event |
| GET | `/health` | Connectivity |
| POST | `/test` | Validate credentials/mapping without creating a real lead |

## Authentication
Preferred HMAC-SHA256 signature over exact raw body plus timestamp and request ID. Example headers:
- `X-Affluxa-Integration`
- `X-Affluxa-Timestamp`
- `X-Affluxa-Request-Id`
- `X-Affluxa-Signature: sha256=<hex>`

Define signing input exactly in implementation, e.g. `timestamp.request_id.raw_body`. Reject stale timestamps, replayed request IDs and invalid signatures. Constant-time comparison, TLS, rate limits and optional IP allowlist. Never put secrets in query parameters.

## Example create payload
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
      "first_name": "John",
      "email": "john@example.com",
      "zip_code": "90210",
      "project_type": "Roof Replacement"
    },
    "metadata": {"source": "website"}
  }
}
```

## Required baseline
`event_id`, `event_type`, `occurred_at`, `lead.external_lead_id`, `campaign_id`, `affiliate_id`, `status`, `fields` object (may be empty). Configure event-specific requiredness. Payout, currency, region, country, tracking and metadata can be optional.

## Events
`lead.created`, `lead.updated`, `lead.status_changed`, `lead.payout_updated`. Deletion only after approved privacy/retention design.
Status events carry new status and event timestamp. Prefer source sequence/version for ordering.

## Mapping
Admin maps incoming JSON paths to canonical fields; supports nested paths, dynamic passthrough, defaults, type/required validation, status translation, date normalization and external affiliate/campaign mapping. Payout semantics must be explicitly defined; do not confuse affiliate payout with buyer price.

## Responses
201 created; 200 updated/duplicate; 400 malformed; 401 invalid auth; 403 scope denied; 404 update target absent; 409 lifecycle conflict; 422 mapping/validation; 429 rate limited; 5xx transient.
Example:
```json
{
  "success": true,
  "message": "Lead synchronized successfully",
  "data": {
    "lead_id": "internal-uuid",
    "external_lead_id": "LEAD-100245",
    "action": "created"
  }
}
```
Errors should contain stable error code, message, field details and request ID. Duplicate events return the prior outcome and cause no side effects.

## Idempotency and event ordering
Unique `(integration_id,event_id)` and `(integration_id,external_lead_id)`. Retries reuse same event ID. Duplicate event does not re-trigger cap or notification. Use source sequence/version where possible; otherwise define timestamp/transition rules and log conflicts. Accepted counts once; sold never counts accepted again.

## CI4 transactional outbox
1. CI4 commits lead transaction.
2. In same local transaction, insert outbox event.
3. Background worker posts event with stable ID and signature.
4. Success marks delivered.
5. Transient failure retries with exponential backoff/jitter.
6. Permanent validation failure goes to dead-letter queue.
7. Admin can inspect/replay using same event ID.
Do not synchronously block lead acceptance on AFFLUXA.

## Illustrative CI4 sender (worker only)
```php
$payload = [
    'event_id' => $eventId, // stable across retries
    'event_type' => 'lead.created',
    'occurred_at' => date(DATE_ATOM),
    'lead' => [
        'external_lead_id' => (string) $lead['id'],
        'campaign_id' => (string) $lead['campaign_id'],
        'affiliate_id' => (string) $lead['affiliate_id'],
        'status' => $canonicalStatus,
        'payout' => (float) $lead['payout'],
        'currency' => 'USD',
        'tracking' => $trackingData,
        'fields' => $dynamicLeadFields
    ]
];
$body = json_encode($payload, JSON_UNESCAPED_SLASHES);
$timestamp = (string) time();
$requestId = $eventId;
$signingInput = $timestamp . '.' . $requestId . '.' . $body;
$signature = hash_hmac('sha256', $signingInput, getenv('AFFLUXA_WEBHOOK_SECRET'));

$client = \Config\Services::curlrequest();
$response = $client->post(
    getenv('AFFLUXA_API_BASE_URL') . '/v1/integration/leads',
    [
        'headers' => [
            'Content-Type' => 'application/json',
            'X-Affluxa-Integration' => getenv('AFFLUXA_INTEGRATION_ID'),
            'X-Affluxa-Timestamp' => $timestamp,
            'X-Affluxa-Request-Id' => $requestId,
            'X-Affluxa-Signature' => 'sha256=' . $signature
        ],
        'body' => $body,
        'http_errors' => false,
        'timeout' => 10
    ]
);
```
Adapt to installed CI4 version. The receiver must verify identical signing input and exact raw body. Sender belongs in background worker, not lead request.

## Integration tests
Valid create; duplicate retry; same external lead update; invalid signature; stale timestamp; replay; missing mapped field; unknown affiliate/campaign; out-of-order event; CI4 acceptance during API outage; worker retry/dead-letter; accepted increments cap once; sold triggers notification once and no cap increment; attribution preserved.
