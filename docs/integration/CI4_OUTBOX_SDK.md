# CI4 Transactional Outbox & AFFLUXA SDK Guidance (M09.7)

## Goal
Synchronize lead snapshots and lifecycle events to AFFLUXA **without blocking** existing CI4 lead acceptance when AFFLUXA is down.

## Required pattern
1. Run the existing CI4 lead write/validation/distribution transaction as today.
2. In the **same DB transaction** (preferred), insert an outbox row with a stable `event_id`.
3. Commit CI4 work. Never roll back CI4 acceptance because AFFLUXA failed.
4. A background worker reads undelivered outbox rows and POSTs to AFFLUXA.
5. On HTTP 2xx duplicate/success acknowledgment, mark the outbox row delivered.
6. On 5xx/network errors, retry with exponential backoff + jitter, reusing the same `event_id` and `Idempotency-Key`.
7. After N failures, move to dead-letter and alert ops — still without affecting CI4.

## Authentication headers
```
Content-Type: application/json
X-Integration-Key: <key-id>
X-Request-Timestamp: <unix-seconds>
X-Request-Id: <unique-per-attempt-or-reuse-stable-id>
X-Signature: hex(HMAC-SHA256(secret, `${timestamp}.${requestId}.${rawBody}`))
Idempotency-Key: <event_id>
```

## Signing rules
- Sign the **exact raw body bytes** that will be sent.
- Rejected if timestamp skew > 300 seconds.
- Replay of the same `X-Request-Id` within the retention window is rejected.
- Reuse `event_id` on retries so AFFLUXA returns duplicate acknowledgment without side effects.

## Version 2 authentication

Use this when CI4 should pass the integration secret directly instead of building an HMAC signature. The JSON body, field validation, idempotency on `event_id`, and response codes match version 1.

```
Content-Type: application/json
Authorization: Bearer <affluxa_sk_…>
X-Request-Timestamp: <unix-seconds>
```

- Base path: `/api/v2/integration`
- `X-Request-Timestamp` uses the same ±300 second window.
- `X-Request-Id` is optional. When present, a repeat inside 900 seconds is rejected.
- The secret is the same value issued for version 1. Revoking the key rejects both versions.
- OpenAPI: `docs/contracts/openapi-v2-integration.yaml`

## Endpoints
Base path: `/api/v1/integration` (HMAC). Version 2 uses `/api/v2/integration` with the same paths.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Connectivity |
| POST | `/leads` | Upsert lead snapshot |
| PATCH | `/leads/{external_lead_id}` | Partial update |
| POST | `/lead-events` | Lifecycle events |
| GET | `/requests/{request_id}` | Status lookup |

OpenAPI: `docs/contracts/openapi-v1-integration.yaml`

## Example PHP worker
See `examples/ci4-outbox/` for a minimal outbox schema, writer snippet, and worker that demonstrates non-blocking delivery.

## Failure simulation checklist
- AFFLUXA 503 → CI4 lead remains accepted; outbox retries.
- Duplicate POST of same `event_id` → HTTP 200 `action=duplicate`; no second cap/WhatsApp side effect.
- Revoked key → HTTP 401; worker dead-letters after retries.
- Stale older event after newer projection → `stale_ignored` without overwrite.

## Configuration
| Variable | Purpose |
|---|---|
| `AFFLUXA_BASE_URL` | e.g. `https://admin.example.com/api/v1/integration` |
| `AFFLUXA_KEY_ID` | Issued key ID |
| `AFFLUXA_HMAC_SECRET` | Shown once at key creation — store in CI4 secret manager |
| `AFFLUXA_OUTBOX_MAX_ATTEMPTS` | Default 12 |
