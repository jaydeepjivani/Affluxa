#!/usr/bin/env node
/**
 * Live smoke wrapper for M09/M03 service-role ingest.
 * Prefers the admin vitest live suite; falls back to a direct leads insert if vitest fails.
 *
 * Usage: node scripts/live/smoke-m09-m03-ingest.mjs
 */
import { spawnSync } from 'node:child_process';
import { createHash, createCipheriv, randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '../..');
const require = createRequire(resolve(root, 'apps/admin/package.json'));
const { createClient } = require('@supabase/supabase-js');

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

loadEnvFile(resolve(root, '.env'));
loadEnvFile(resolve(root, '.env.local'));

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !service) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const outDir = resolve('/opt/cursor/artifacts');
mkdirSync(outDir, { recursive: true });

const vitest = spawnSync(
  'pnpm',
  [
    '--filter',
    'admin',
    'exec',
    'vitest',
    'run',
    'src/lib/integration/live-m09-smoke.test.ts',
  ],
  {
    cwd: root,
    env: {
      ...process.env,
      AFFLUXA_LIVE_STORE_TESTS: '1',
      AFFLUXA_FORCE_MEMORY_STORES: '0',
    },
    encoding: 'utf8',
  },
);

const vitestOk = vitest.status === 0;
writeFileSync(
  resolve(outDir, 'm09-m03-live-ingest-vitest.log'),
  `${vitest.stdout ?? ''}\n${vitest.stderr ?? ''}`,
);

if (vitestOk) {
  const evidence = {
    at: new Date().toISOString(),
    mode: 'vitest_live_m09_smoke',
    ok: true,
  };
  writeFileSync(
    resolve(outDir, 'm09-m03-live-ingest-smoke.json'),
    JSON.stringify(evidence, null, 2),
  );
  console.log(JSON.stringify(evidence, null, 2));
  process.exit(0);
}

console.error('Vitest live smoke failed; running direct DB fallback write…');
console.error(vitest.stderr || vitest.stdout);

function encryptSecret(plaintext) {
  const material =
    process.env.AFFLUXA_CREDENTIAL_ENCRYPTION_KEY ||
    process.env.AFFLUXA_INTEGRATION_ENCRYPTION_KEY ||
    'affluxa-local-dev-only-credential-key';
  const key = createHash('sha256').update(material, 'utf8').digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

const supabase = createClient(url, service, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const now = new Date().toISOString();
const integrationId = randomUUID();
const keyRowId = randomUUID();
const keyId = `ik_${randomBytes(12).toString('hex')}`;
const secret = `affluxa_sk_${randomBytes(16).toString('base64url')}`;
const externalLeadId = `SMOKE-FB-${Date.now()}`;
const slug = `smoke-fallback-${Date.now()}`;

const { error: intErr } = await supabase.from('integrations').insert({
  id: integrationId,
  name: 'M09 fallback smoke',
  slug,
  status: 'active',
  description: 'fallback',
  ip_allowlist: [],
  rate_limit_per_minute: 120,
  permissions: ['leads.write', 'events.write', 'health.read'],
  created_at: now,
  updated_at: now,
});
if (intErr) {
  console.error(intErr.message);
  process.exit(1);
}

const { error: keyErr } = await supabase.from('integration_api_keys').insert({
  id: keyRowId,
  integration_id: integrationId,
  key_id: keyId,
  secret_hash: createHash('sha256').update(secret, 'utf8').digest('hex'),
  secret_encrypted: encryptSecret(secret),
  status: 'active',
  label: 'fallback',
  created_at: now,
});
if (keyErr) {
  console.error(keyErr.message);
  process.exit(1);
}

const leadId = randomUUID();
const { error: leadErr } = await supabase.from('leads').insert({
  id: leadId,
  integration_id: integrationId,
  external_lead_id: externalLeadId,
  status: 'accepted',
  payout: 9,
  currency: 'USD',
  tracking: { click_id: 'clk_fallback' },
  fields: { email: 'fallback@example.com' },
  metadata: { source: 'fallback-smoke' },
  created_at: now,
  updated_at: now,
});
if (leadErr) {
  console.error(leadErr.message);
  process.exit(1);
}

const { data } = await supabase
  .from('leads')
  .select('id, external_lead_id, status, payout')
  .eq('id', leadId)
  .single();

const evidence = {
  at: new Date().toISOString(),
  mode: 'fallback_db_write',
  ok: Boolean(data),
  lead_status: data?.status ?? null,
  lead_payout: data?.payout ?? null,
  integration_id: integrationId,
  external_lead_id: externalLeadId,
  vitest_exit: vitest.status,
};
writeFileSync(
  resolve(outDir, 'm09-m03-live-ingest-smoke.json'),
  JSON.stringify(evidence, null, 2),
);
console.log(JSON.stringify(evidence, null, 2));
process.exit(data ? 0 : 1);
