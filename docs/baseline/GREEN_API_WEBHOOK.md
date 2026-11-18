# GREEN-API webhook configuration

Affluxa does **not** use `GREEN_API_WEBHOOK_SECRET`.

Configure the GREEN-API instance with:

| GREEN-API field | Affluxa value |
|---|---|
| **Webhook URL** (`webhookUrl`) | `{AFFLUXA_PUBLIC_APP_URL}/api/webhooks/green-api` |
| **Webhook authorization** (`webhookUrlToken`) | Same token Affluxa stores (hashed) as webhook auth; GREEN-API sends it as the HTTP `Authorization` header |

## Authorization header

GREEN-API will call Affluxa with:

```http
Authorization: <webhookUrlToken>
```

Affluxa also accepts `Authorization: Bearer <webhookUrlToken>` and legacy `X-Green-Api-Secret`.

## Enable status callbacks

When applying settings, enable at least:

- `outgoingAPIMessageWebhook=yes`
- `outgoingMessageWebhook=yes`
- `incomingMessageStatusWebhook=yes`

## Ops commands

```bash
# Requires GREEN_API_API_URL / INSTANCE_ID / TOKEN and a public AFFLUXA_PUBLIC_APP_URL
pnpm live:configure-green-api-webhook
```

This writes `GREEN_API_WEBHOOK_AUTH_TOKEN` to gitignored `.env` and calls GREEN-API `setSettings` when the public URL is not localhost.

Also paste the same token into admin **WhatsApp → Webhook authorization token** (or rely on encrypted settings sync in a later wiring pass).

## Staging example

With `AFFLUXA_PUBLIC_APP_URL=https://leads.adafftech.com`:

- Webhook URL: `https://leads.adafftech.com/api/webhooks/green-api`
- Authorization header: `Authorization: <GREEN_API_WEBHOOK_AUTH_TOKEN>` (from gitignored `.env`)

## Local note

`http://127.0.0.1:3000` cannot receive GREEN-API callbacks. Keep `NEXT_PUBLIC_APP_URL` local for admin dev; use `AFFLUXA_PUBLIC_APP_URL` for provider webhooks.
