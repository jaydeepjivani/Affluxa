#!/usr/bin/env node
/**
 * Live smoke wrapper for M06 WhatsApp service-role repository.
 * Usage: AFFLUXA_LIVE_STORE_TESTS=1 node scripts/live/smoke-m06-whatsapp.mjs
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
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

loadEnvFile(resolve(root, '.env'));
loadEnvFile(resolve(root, '.env.local'));

if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing Supabase URL / service-role env');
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
    'src/lib/whatsapp/live-m06-smoke.test.ts',
  ],
  {
    cwd: root,
    env: {
      ...process.env,
      AFFLUXA_LIVE_STORE_TESTS: '1',
      AFFLUXA_FORCE_MEMORY_STORES: '',
    },
    encoding: 'utf8',
  },
);

writeFileSync(
  resolve(outDir, 'm06-live-whatsapp-vitest.log'),
  `${vitest.stdout ?? ''}\n${vitest.stderr ?? ''}`,
);

const evidence = {
  at: new Date().toISOString(),
  mode: 'vitest_live_m06_smoke',
  ok: vitest.status === 0,
  exit: vitest.status,
};
writeFileSync(
  resolve(outDir, 'm06-live-whatsapp-smoke.json'),
  JSON.stringify(evidence, null, 2),
);
console.log(JSON.stringify(evidence, null, 2));
if (vitest.status !== 0) {
  console.error(vitest.stderr || vitest.stdout);
}
process.exit(vitest.status === 0 ? 0 : 1);
