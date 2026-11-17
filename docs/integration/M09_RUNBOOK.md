# M09 Lead Ingestion — Operations Runbook

## Components
- Integration registry + HMAC keys (admin UI `/integrations`)
- Versioned API under `/api/v1/integration/*`
- Lead projection tables (`leads`, history)
- Request logs (redacted)
- Downstream stubs: rotator accepted conversions + WhatsApp notification queue

## Environment
| Variable | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | prod | Public Supabase URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | prod | Anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | prod | Server-only writes |
| `AFFLUXA_CREDENTIAL_ENCRYPTION_KEY` | prod | Encrypts integration secrets at rest |

Local/CI without Supabase uses an in-process memory store for admin + ingest (documented blocker for live persistence).

## Key rotation
1. Admin → Integrations → Issue key (copy secret once).
2. Deploy secret to CI4 secret manager.
3. Revoke previous key after cutover.
4. Revoked keys fail authentication immediately.

## Monitoring
- Search request logs by `request_id`, path, outcome.
- Alert on elevated `rejected` / `error` outcomes and dead-letter outbox depth in CI4.
- Cap/WhatsApp side effects are idempotent per `(integration, external_lead_id)`.

## Incident: AFFLUXA outage
1. Confirm CI4 continues accepting leads (outbox backlog grows).
2. Restore AFFLUXA; worker drains pending outbox.
3. Verify duplicate event IDs acknowledge without double-counting.

## Rollback
- Disable integration status (`inactive`/`suspended`) to reject new traffic.
- SQL rollback notes are in each `supabase/migrations/20261117120*_m09_*.sql` header.
