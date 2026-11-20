import {
  statusFromEventType,
  applyFieldMappings,
  validateLeadSyncPayload,
  type IntegrationKeyPublic,
  type IntegrationRecord,
  type MappingConfig,
} from '@affluxa/shared';
import { CI4_LEAD_SYNC_PAYLOAD_EXAMPLE, type Ci4WebhookEnv } from './ci4-webhook-docs';

/** Pure helpers for the /integrations screens (no I/O, safe on server and client). */

export const INTEGRATION_STATUS_TONE: Record<string, string> = {
  active: 'tone-active',
  inactive: 'tone-archived',
  suspended: 'tone-bad',
};

/** Outcomes the ingest pipeline writes to integration_request_logs. */
export const REQUEST_LOG_OUTCOMES = ['success', 'duplicate', 'rejected', 'error'] as const;

export const REQUEST_OUTCOME_TONE: Record<string, string> = {
  success: 'tone-active',
  duplicate: 'tone-draft',
  rejected: 'tone-bad',
  error: 'tone-paused',
};

export const KEY_STATUS_TONE: Record<string, string> = {
  active: 'tone-active',
  revoked: 'tone-archived',
  rotated: 'tone-archived',
};

export const INTEGRATION_PERMISSION_NOTES: Record<string, string> = {
  'leads.write': 'Create and update leads',
  'events.write': 'Send lead events (sold, payout)',
  'health.read': 'Call the health check',
};

export const cap = (value: string) => (value ? value.charAt(0).toUpperCase() + value.slice(1) : value);

/** Filter tabs from known values; an unknown current value (old links) is kept as its own tab. */
export function tabValues(known: readonly string[], current: string | undefined): string[] {
  const values = ['', ...known];
  if (current && !known.includes(current)) values.push(current);
  return values;
}

/** Comma-separated IP/CIDR list, split exactly like the create action does. */
export function splitIpList(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * The payload the create action sends to createIntegration, built from form values.
 * Shared by the action and the form's live validation so both see the same input.
 */
export function integrationPayloadFromForm(get: (name: string) => FormDataEntryValue | null) {
  return {
    name: String(get('name') ?? ''),
    slug: String(get('slug') ?? ''),
    status: String(get('status') ?? 'active'),
    description: String(get('description') ?? ''),
    rate_limit_per_minute: Number(get('rate_limit_per_minute') ?? 120),
    ip_allowlist: splitIpList(String(get('ip_allowlist') ?? '')),
  };
}

/** Suggest a kebab-case slug from a name (the server still validates/lowercases it). */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '');
}

export function durationLabel(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(ms >= 10_000 ? 0 : 1)} s`;
  return `${Math.round(ms)} ms`;
}

/** Colour tone for an HTTP status code. */
export function statusCodeTone(code: number): string {
  if (code >= 500) return 'tone-paused';
  if (code >= 400) return 'tone-bad';
  return 'tone-active';
}

type LogLike = { outcome: string; duration_ms: number; status_code: number };

export function requestLogStats(logs: readonly LogLike[]) {
  const counts: Record<string, number> = {};
  for (const log of logs) counts[log.outcome] = (counts[log.outcome] ?? 0) + 1;
  const durations = logs.map((l) => l.duration_ms).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  const p95 = durations.length ? durations[Math.min(durations.length - 1, Math.floor(durations.length * 0.95))] : null;
  return {
    total: logs.length,
    counts,
    failed: (counts.rejected ?? 0) + (counts.error ?? 0),
    p95,
  };
}

/** Where the public webhook base URL comes from (mirrors resolveCi4WebhookBaseUrl). */
export function webhookUrlSource(
  env: Ci4WebhookEnv,
  baseUrl: string,
): { source: 'AFFLUXA_PUBLIC_APP_URL' | 'NEXT_PUBLIC_APP_URL' | 'fallback'; local: boolean } {
  const source = env.AFFLUXA_PUBLIC_APP_URL?.trim()
    ? 'AFFLUXA_PUBLIC_APP_URL'
    : env.NEXT_PUBLIC_APP_URL?.trim()
      ? 'NEXT_PUBLIC_APP_URL'
      : 'fallback';
  let local = source === 'fallback';
  try {
    const host = new URL(baseUrl).hostname;
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]' || host.endsWith('.local')) {
      local = true;
    }
  } catch {
    local = true;
  }
  return { source, local };
}

/** Response codes the ingest routes return (ingest-http.ts, integration-auth.ts, integration-ingest.ts). */
export const CI4_RESPONSES: readonly { code: string; meaning: string; messages: string; ci4: string; tone: string }[] = [
  { code: '200', meaning: 'Processed', messages: 'Body includes the action taken (created, updated, stale_ignored or duplicate).', ci4: 'Done', tone: 'tone-active' },
  { code: '400', meaning: 'Bad body', messages: 'Invalid JSON body.', ci4: 'Fix, then resend', tone: 'tone-bad' },
  {
    code: '401',
    meaning: 'Auth failed',
    messages:
      'Missing required authentication headers. · Invalid request timestamp. · Request timestamp outside allowed window. · Invalid or revoked integration key. · Replay detected for request ID. · Invalid signature.',
    ci4: 'Re-sign with a new X-Request-Id',
    tone: 'tone-bad',
  },
  { code: '403', meaning: 'Not allowed', messages: 'Integration is inactive. · Client IP not allowlisted.', ci4: 'Hold until re-enabled', tone: 'tone-archived' },
  { code: '404', meaning: 'Not found', messages: 'Lead not found. · Request not found.', ci4: 'Send POST /leads first', tone: 'tone-bad' },
  { code: '413', meaning: 'Too large', messages: 'Request body too large. (max 256 KB)', ci4: 'Trim fields', tone: 'tone-bad' },
  { code: '422', meaning: 'Rejected payload', messages: 'Validation or mapping error, e.g. “lead.status is invalid.” or “Unknown status mapping for: …”.', ci4: 'Fix mapping, then resend', tone: 'tone-bad' },
  { code: '429', meaning: 'Rate limited', messages: 'Rate limit exceeded. (per-integration limit per minute)', ci4: 'Back off and retry', tone: 'tone-paused' },
  { code: '5xx', meaning: 'Server error', messages: 'Internal error or downstream timeout.', ci4: 'Retry with backoff', tone: 'tone-paused' },
];

export type ReadinessCheck = { ok: boolean; title: string; detail: string; href?: string; action?: string };

/** CI4 go-live checklist for one integration, from data the admin service already returns. */
export function readinessChecks(input: {
  integration: Pick<IntegrationRecord, 'id' | 'slug' | 'status'>;
  keys: readonly Pick<IntegrationKeyPublic, 'status'>[] | null;
  mapping: { custom: boolean; fields: number; statuses: number } | null;
  /** Formatted time of the newest 200 on GET /health, or null when there is none. */
  lastHealth: string | null;
}): ReadinessCheck[] {
  const { integration, keys, mapping, lastHealth } = input;
  const detailHref = `/integrations/${integration.id}`;
  const active = integration.status === 'active';
  const activeKeys = keys ? keys.filter((k) => k.status === 'active').length : 0;
  return [
    {
      ok: active,
      title: 'Integration active',
      detail: active ? `${integration.slug} accepts calls.` : `Status is ${integration.status} — CI4 calls get 403 “Integration is inactive.”`,
      ...(active ? {} : { href: detailHref, action: 'Open integration' }),
    },
    {
      ok: activeKeys > 0,
      title: 'Active HMAC key',
      detail:
        keys == null
          ? 'Keys could not be loaded.'
          : activeKeys > 0
            ? `${activeKeys} active · set AFFLUXA_INTEGRATION_KEY_ID / _SECRET in CI4`
            : 'No active key — issue one; the secret is shown once.',
      ...(activeKeys > 0 ? {} : { href: `${detailHref}#credentials`, action: 'Issue key' }),
    },
    {
      // The identity mapping works out of the box, so it counts as ready; custom mappings are optional.
      ok: mapping != null,
      title: 'Field mappings',
      detail:
        mapping == null
          ? 'Mappings could not be loaded.'
          : mapping.custom
            ? `${mapping.fields} field · ${mapping.statuses} status mappings`
            : 'Default identity mapping (works as-is). Add custom mappings only if CI4 field names differ.',
      ...(mapping?.custom ? {} : { href: `${detailHref}#mapping`, action: 'Add mappings' }),
    },
    {
      ok: Boolean(lastHealth),
      title: 'Health check passed',
      detail: lastHealth ? `Last 200 on GET /health · ${lastHealth}` : 'No successful GET /health in recent logs — run it from CI4.',
      href: `/integrations/request-logs?integration_id=${encodeURIComponent(integration.id)}`,
      action: 'Open request logs',
    },
  ];
}

/** Signing string the server verifies: `${timestamp}.${requestId}.${rawBody}`. */
export function signingString(timestamp: string, requestId: string, rawBody: string): string {
  return `${timestamp}.${requestId}.${rawBody}`;
}

export const SAMPLE_LEAD_PAYLOAD = JSON.stringify(CI4_LEAD_SYNC_PAYLOAD_EXAMPLE, null, 2);

export type MappingTestResult =
  | { ok: true; value: Record<string, unknown>; ignored: string[] }
  | { ok: false; code: 'JSON' | 'VALIDATION' | 'MAPPING'; error: string };

/** Keys ingest copies from the mapping output onto the validated lead (integration-ingest.ts overlay). */
const OVERLAY_KEYS = ['external_lead_id', 'campaign_id', 'affiliate_id', 'status', 'region', 'country', 'payout', 'currency', 'tracking', 'fields', 'metadata'];

/**
 * Mirror of the ingest overlay: start from the validated lead and copy only the keys ingest
 * applies, with the same rules (payout only when numeric, status only when it resolves to a
 * canonical status, tracking/fields/metadata merged). Returns the stored lead and the mapped
 * keys ingest would ignore.
 */
export function overlayMappedLead(lead: Record<string, unknown>, mapped: Record<string, unknown>): { lead: Record<string, unknown>; ignored: string[] } {
  const out: Record<string, unknown> = { ...lead };
  const ignored: string[] = [];
  const str = (v: unknown) => (v == null ? null : String(v));
  for (const [key, value] of Object.entries(mapped)) {
    if (!OVERLAY_KEYS.includes(key)) {
      ignored.push(key);
      continue;
    }
    switch (key) {
      case 'external_lead_id':
        if (value != null) out.external_lead_id = String(value);
        break;
      case 'status': {
        const status = typeof value === 'string' ? statusFromEventType('lead.status_changed', value) : null;
        if (status) out.status = status;
        else ignored.push('status (not a canonical status)');
        break;
      }
      case 'payout':
        if (typeof value === 'number') out.payout = value;
        else ignored.push('payout (not a number)');
        break;
      case 'tracking':
        if (value && typeof value === 'object') {
          out.tracking = {
            ...((out.tracking as Record<string, unknown>) ?? {}),
            ...Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([, v]) => v != null && v !== '')),
          };
        }
        break;
      case 'fields':
      case 'metadata':
        if (value && typeof value === 'object') out[key] = { ...((out[key] as Record<string, unknown>) ?? {}), ...(value as Record<string, unknown>) };
        break;
      default:
        if (value !== undefined) out[key] = str(value);
    }
  }
  return { lead: out, ignored };
}

/**
 * Dry-run of POST /leads: validate like the ingest route, then apply the integration's
 * mappings (or the identity mapping when none are configured). Nothing is saved or sent.
 */
export function testMappingSample(raw: string, config: MappingConfig, identity: MappingConfig): MappingTestResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, code: 'JSON', error: 'Sample body is not valid JSON.' };
  }
  const validated = validateLeadSyncPayload(parsed);
  if (!validated.ok) {
    return {
      ok: false,
      code: 'VALIDATION',
      error: validated.fields?.length ? `${validated.error} (${validated.fields.join(', ')})` : validated.error,
    };
  }
  const mapped = applyFieldMappings(
    { ...validated.value, lead: validated.value.lead },
    config.field_mappings.length ? config : identity,
  );
  if (!mapped.ok) return { ok: false, code: 'MAPPING', error: mapped.error };
  const stored = overlayMappedLead(validated.value.lead as unknown as Record<string, unknown>, mapped.value);
  return { ok: true, value: stored.lead, ignored: stored.ignored };
}

/** Flatten a mapped lead into display rows (nested objects shown as JSON). */
export function mappedRows(value: Record<string, unknown>): { key: string; value: string }[] {
  return Object.entries(value).map(([key, v]) => ({
    key,
    value: v != null && typeof v === 'object' ? JSON.stringify(v) : String(v),
  }));
}
