#!/usr/bin/env node
/**
 * Live M08 reporting p95 measurement against staging (opt-in).
 * Uses service-role PostgREST queries representative of dashboard / affiliate /
 * audit search paths and compares to REPORTING_PERFORMANCE_TARGETS.
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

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

const TARGETS = {
  admin_dashboard_p95_ms: 1500,
  affiliate_report_p95_ms: 1000,
  audit_search_p95_ms: 1200,
};

const AFFILIATE_ID = '11111111-1111-4111-8111-111111111111';
const ITERATIONS = Number(process.env.AFFLUXA_P95_ITERS || 20);

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return sorted[idx];
}

async function timeQuery(label, fn) {
  const samples = [];
  for (let i = 0; i < ITERATIONS; i += 1) {
    const started = performance.now();
    await fn();
    samples.push(performance.now() - started);
  }
  samples.sort((a, b) => a - b);
  return {
    label,
    iterations: ITERATIONS,
    min_ms: Number(samples[0].toFixed(2)),
    median_ms: Number(percentile(samples, 50).toFixed(2)),
    p95_ms: Number(percentile(samples, 95).toFixed(2)),
    max_ms: Number(samples[samples.length - 1].toFixed(2)),
  };
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const sb = createClient(url, key, { auth: { persistSession: false } });

const results = [];

results.push(
  await timeQuery('admin_dashboard_leads_scan', async () => {
    const { error } = await sb
      .from('leads')
      .select(
        'id, affiliate_id, campaign_id, status, payout, currency, source_occurred_at, accepted_at, sold_at',
      )
      .limit(50_000);
    if (error) throw new Error(error.message);
  }),
);

results.push(
  await timeQuery('affiliate_report_period', async () => {
    const { error } = await sb
      .from('leads')
      .select('id, status, payout, currency, source_occurred_at, accepted_at, sold_at')
      .eq('affiliate_id', AFFILIATE_ID)
      .gte('source_occurred_at', '2020-01-01T00:00:00.000Z')
      .order('source_occurred_at', { ascending: false })
      .limit(50_000);
    if (error) throw new Error(error.message);
  }),
);

results.push(
  await timeQuery('audit_search_action', async () => {
    const { error } = await sb
      .from('admin_audit_logs')
      .select('id, action, actor_id, resource_type, resource_id, created_at, metadata')
      .eq('action', 'invoice.generate')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
  }),
);

results.push(
  await timeQuery('postback_logs_affiliate', async () => {
    const { error } = await sb
      .from('postback_logs')
      .select('id, outcome, event_id, created_at')
      .eq('affiliate_id', AFFILIATE_ID)
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
  }),
);

results.push(
  await timeQuery('affiliate_invoices_status_period', async () => {
    const { error } = await sb
      .from('affiliate_invoices')
      .select('id, invoice_status, period_start, period_end, amount')
      .eq('invoice_status', 'awaiting_upload')
      .order('period_start', { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
  }),
);

const indexProbe = spawnSync(
  'psql',
  [
    process.env.DATABASE_URL,
    '-v',
    'ON_ERROR_STOP=1',
    '-Atc',
    `SELECT indexname FROM pg_indexes WHERE schemaname='public' AND indexname IN (
      'leads_affiliate_occurred_idx',
      'leads_campaign_status_idx',
      'leads_status_sold_at_idx',
      'postback_logs_affiliate_created_idx',
      'affiliate_invoices_status_period_idx',
      'admin_audit_logs_action_created_idx'
    ) ORDER BY 1;`,
  ],
  { encoding: 'utf8' },
);

const indexesPresent = (indexProbe.stdout || '')
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean);

const mapped = {
  admin_dashboard: results.find((r) => r.label === 'admin_dashboard_leads_scan'),
  affiliate_report: results.find((r) => r.label === 'affiliate_report_period'),
  audit_search: results.find((r) => r.label === 'audit_search_action'),
};

const comparisons = {
  admin_dashboard: {
    target_ms: TARGETS.admin_dashboard_p95_ms,
    p95_ms: mapped.admin_dashboard.p95_ms,
    pass: mapped.admin_dashboard.p95_ms <= TARGETS.admin_dashboard_p95_ms,
  },
  affiliate_report: {
    target_ms: TARGETS.affiliate_report_p95_ms,
    p95_ms: mapped.affiliate_report.p95_ms,
    pass: mapped.affiliate_report.p95_ms <= TARGETS.affiliate_report_p95_ms,
  },
  audit_search: {
    target_ms: TARGETS.audit_search_p95_ms,
    p95_ms: mapped.audit_search.p95_ms,
    pass: mapped.audit_search.p95_ms <= TARGETS.audit_search_p95_ms,
  },
};

const ok =
  indexProbe.status === 0 &&
  indexesPresent.length >= 6 &&
  Object.values(comparisons).every((c) => c.pass);

const evidence = {
  at: new Date().toISOString(),
  mode: 'live_m08_reporting_p95',
  project_ref: process.env.SUPABASE_PROJECT_REF ?? null,
  iterations: ITERATIONS,
  note:
    'Measured against current staging row volume via service-role PostgREST. Not a synthetic load test.',
  indexes_present: indexesPresent,
  queries: results,
  targets: TARGETS,
  comparisons,
  ok,
};

const outDir = resolve('/opt/cursor/artifacts');
mkdirSync(outDir, { recursive: true });
writeFileSync(
  resolve(outDir, 'm08-reporting-p95.json'),
  JSON.stringify(evidence, null, 2),
);
writeFileSync(
  resolve(root, 'docs/baseline/M08_REPORTING_P95_EVIDENCE.json'),
  JSON.stringify(evidence, null, 2),
);

console.log(JSON.stringify(evidence, null, 2));
if (indexProbe.status !== 0) {
  console.error(indexProbe.stderr || 'psql index probe failed');
}
process.exit(ok ? 0 : 1);
