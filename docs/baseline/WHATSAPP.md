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

## Secrets / webhook auth
- GREEN-API API token stored as `token_encrypted` (AES-256-GCM via `AFFLUXA_CREDENTIAL_ENCRYPTION_KEY`).
- **Do not use `GREEN_API_WEBHOOK_SECRET`.** GREEN-API uses:
  - **Webhook URL** (`webhookUrl`) → `{AFFLUXA_PUBLIC_APP_URL}/api/webhooks/green-api`
  - **Webhook authorization** (`webhookUrlToken`) → sent as the HTTP `Authorization` header on callbacks
- Affluxa stores that token as SHA-256 `webhook_secret_hash` and verifies `Authorization` (raw token or `Bearer`).
- Public settings API returns `has_token` / `token_last4` / `has_webhook_secret` only — secrets are never returned to clients or written to logs.
- Ops helper: `pnpm live:configure-green-api-webhook` (see `docs/baseline/GREEN_API_WEBHOOK.md`).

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
1. Configure instance ID + API token in admin `/whatsapp`.
2. Set Affluxa webhook authorization token (same value as GREEN-API `webhookUrlToken`).
3. Create active template (approved macros only) and sold rule.
4. Verify affiliate number; clear admin suspension if appropriate.
5. In GREEN-API console (or `pnpm live:configure-green-api-webhook`):
   - Webhook URL = `{public origin}/api/webhooks/green-api`
   - Webhook authorization header / `webhookUrlToken` = the Affluxa token
   - Enable outgoing API / message status webhooks
6. Schedule worker ticks (`POST /api/whatsapp/worker`) or platform cron.
7. Search redacted logs on `/notification-logs`.
