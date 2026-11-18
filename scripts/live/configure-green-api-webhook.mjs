#!/usr/bin/env node
/**
 * Configure GREEN-API instance webhookUrl + webhookUrlToken (Authorization header).
 * GREEN_API_WEBHOOK_SECRET is not used.
 *
 * Env:
 *   GREEN_API_API_URL, GREEN_API_INSTANCE_ID, GREEN_API_TOKEN (required)
 *   AFFLUXA_PUBLIC_APP_URL or NEXT_PUBLIC_APP_URL (public https origin)
 *   GREEN_API_WEBHOOK_AUTH_TOKEN (optional; generated if missing)
 */
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '../..');

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const i = line.indexOf('=');
    const k = line.slice(0, i);
    const v = line.slice(i + 1);
    if (!process.env[k]) process.env[k] = v;
  }
}

function upsertEnv(path, updates) {
  const lines = existsSync(path) ? readFileSync(path, 'utf8').split('\n') : [];
  const seen = new Set();
  const out = [];
  for (const ln of lines) {
    if (!ln || ln.startsWith('#') || !ln.includes('=')) {
      out.push(ln);
      continue;
    }
    const k = ln.split('=', 1)[0];
    if (k in updates) {
      out.push(`${k}=${updates[k]}`);
      seen.add(k);
    } else out.push(ln);
  }
  for (const [k, v] of Object.entries(updates)) {
    if (!seen.has(k)) out.push(`${k}=${v}`);
  }
  writeFileSync(path, `${out.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n').replace(/\n*$/, '\n')}`);
}

loadEnvFile(resolve(root, '.env'));
loadEnvFile(resolve(root, '.env.local'));
loadEnvFile(resolve(root, 'apps/admin/.env.local'));

const apiUrl = (process.env.GREEN_API_API_URL || '').replace(/\/+$/, '');
const instanceId = process.env.GREEN_API_INSTANCE_ID || '';
const apiToken = process.env.GREEN_API_TOKEN || '';
// Webhook origin must be the public Affluxa URL — never fall back to local NEXT_PUBLIC_APP_URL.
const publicBase = (process.env.AFFLUXA_PUBLIC_APP_URL || '').replace(/\/+$/, '');

if (!apiUrl || !instanceId || !apiToken) {
  console.error('Missing GREEN_API_API_URL / GREEN_API_INSTANCE_ID / GREEN_API_TOKEN');
  process.exit(2);
}

const token =
  process.env.GREEN_API_WEBHOOK_AUTH_TOKEN?.trim() ||
  randomBytes(24).toString('base64url');
const webhookUrl = publicBase
  ? `${publicBase}/api/webhooks/green-api`
  : '(set AFFLUXA_PUBLIC_APP_URL first)';
const authorizationHeader = `Authorization: ${token}`;

const summary = {
  webhookUrl,
  webhookAuthorizationHeader: authorizationHeader,
  greenApiFields: {
    webhookUrl: publicBase ? webhookUrl : null,
    webhookUrlToken: token,
    outgoingAPIMessageWebhook: 'yes',
    incomingMessageStatusWebhook: 'yes',
    outgoingMessageWebhook: 'yes',
  },
  notes: [
    'Do not use GREEN_API_WEBHOOK_SECRET.',
    'Paste webhookUrl into GREEN-API console (or rely on setSettings below).',
    'Paste webhookUrlToken as the Webhook authorization / Authorization header value.',
    'Affluxa verifies Authorization (raw or Bearer) against the hashed token in whatsapp_settings.',
  ],
};

console.log('Webhook URL:', webhookUrl);
console.log('Webhook authorization header:', authorizationHeader);

upsertEnv(resolve(root, '.env'), {
  GREEN_API_WEBHOOK_AUTH_TOKEN: token,
  ...(publicBase ? { AFFLUXA_PUBLIC_APP_URL: publicBase } : {}),
});
upsertEnv(resolve(root, 'apps/admin/.env.local'), {
  GREEN_API_WEBHOOK_AUTH_TOKEN: token,
  ...(publicBase ? { AFFLUXA_PUBLIC_APP_URL: publicBase } : {}),
});

mkdirSync('/opt/cursor/artifacts', { recursive: true });
writeFileSync(
  '/opt/cursor/artifacts/green-api-webhook-config.json',
  JSON.stringify(
    {
      ...summary,
      // token omitted from artifact beyond header form for operators
      webhookAuthorizationHeader: authorizationHeader,
      webhookUrlTokenConfigured: true,
    },
    null,
    2,
  ),
);
if (!publicBase || /localhost|127\.0\.0\.1/i.test(publicBase)) {
  console.log(
    'SKIP setSettings: AFFLUXA_PUBLIC_APP_URL must be a public https origin (not localhost).',
  );
  console.log('Token saved to gitignored .env as GREEN_API_WEBHOOK_AUTH_TOKEN.');
  process.exit(0);
}

const endpoint = `${apiUrl}/waInstance${instanceId}/setSettings/${apiToken}`;
const payload = {
  webhookUrl,
  webhookUrlToken: token,
  outgoingAPIMessageWebhook: 'yes',
  outgoingMessageWebhook: 'yes',
  incomingMessageStatusWebhook: 'yes',
};

const res = await fetch(endpoint, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(payload),
});
const body = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error('setSettings failed', res.status, body);
  process.exit(1);
}
console.log('GREEN-API setSettings ok:', JSON.stringify(body));

// Persist hash hint for operators (not the raw token again)
const hash = createHash('sha256').update(token, 'utf8').digest('hex');
summary.webhookUrlTokenSha256 = hash;
writeFileSync(
  '/opt/cursor/artifacts/green-api-webhook-config.json',
  JSON.stringify(summary, null, 2),
);
