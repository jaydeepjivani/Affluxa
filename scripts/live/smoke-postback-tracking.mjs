#!/usr/bin/env node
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
    'src/lib/postbacks/live-postback-tracking-smoke.test.ts',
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
  resolve(outDir, 'postback-tracking-live-vitest.log'),
  `${vitest.stdout ?? ''}\n${vitest.stderr ?? ''}`,
);
const evidence = {
  at: new Date().toISOString(),
  mode: 'vitest_live_postback_tracking_smoke',
  ok: vitest.status === 0,
  exit: vitest.status,
};
writeFileSync(
  resolve(outDir, 'postback-tracking-live-smoke.json'),
  JSON.stringify(evidence, null, 2),
);
console.log(JSON.stringify(evidence, null, 2));
if (vitest.status !== 0) console.error(vitest.stderr || vitest.stdout);
process.exit(vitest.status === 0 ? 0 : 1);
