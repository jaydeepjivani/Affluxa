# WhatsApp / GREEN-API runbook (M06)

## Purpose
Asynchronous sold-lead WhatsApp notifications via GREEN-API. Provider outages must never block CI4 lead ingest (ADR-008).

## Components
| Layer | Location |
|---|---|
| Schema | `supabase/migrations/20261117160000_m06_whatsapp.sql` |
| Domain | `packages/shared/src/whatsapp-*.ts` |
| Admin services | `apps/admin/src/lib/whatsapp/` |
| Admin UI | `/whatsapp`, `/notification-logs` |
| Webhook | `POST /api/webhooks/green-api` |
| Worker tick | `POST /api/whatsapp/worker` (admin) |

## Secrets
- GREEN-API API token stored as `token_encrypted` (AES-256-GCM via `AFFLUXA_CREDENTIAL_ENCRYPTION_KEY`).
- Webhook shared secret stored as SHA-256 `webhook_secret_hash`.
- Public settings API returns `has_token` / `token_last4` / `has_webhook_secret` only — secrets are never returned to clients or written to logs.
- Optional env placeholders: `GREEN_API_*` in `.env.example` (do not commit real values).

## Eligibility
A queue item is sendable only when:
1. Provider `is_enabled`
2. Affiliate preference exists and is not `admin_suspended`
3. Matching enabled rule for `lead.sold` (campaign filter optional)
4. Opt-in / verified checks required by the rule pass (`effectiveWhatsAppOptIn`)

Admin suspension always overrides affiliate preference (M05.5 / M06.2).

## Queue / retries
- Sold ingest calls `enqueue_sold_whatsapp_notification` (idempotent on event + sold-lead keys).
- Worker claims with `SKIP LOCKED`, exponential backoff, max attempts → `dead_letter`.
- Stale `processing` locks older than 15 minutes are reclaimed on the next claim.
- `service_role` is granted `EXECUTE` on enqueue/claim RPCs.
- API acceptance (`accepted`) is **not** delivery; webhooks advance `sent` / `delivered` / `read` / `failed` (including provider terminal failures such as `noAccount` / `notInGroup` / `suspended`).
- Callback events dedupe on `(provider_message_id, provider_event_id)`.
- Affiliates never SELECT raw `notification_logs`; limited history stays in the M05 portal summary path.

## Local / CI
Without live Supabase, runtime uses `WhatsAppMemoryStore` (ADR-032). Live migration apply remains blocked until Docker/credentials exist (see `tracking/BLOCKERS.md`).

## Ops checklist
1. Configure instance ID + token + webhook secret in admin `/whatsapp`.
2. Create active template (approved macros only) and sold rule.
3. Verify affiliate number; clear admin suspension if appropriate.
4. Point GREEN-API webhook to `/api/webhooks/green-api` with shared secret header `X-Green-Api-Secret`.
5. Schedule worker ticks (`POST /api/whatsapp/worker`) or platform cron.
6. Search redacted logs on `/notification-logs`.
