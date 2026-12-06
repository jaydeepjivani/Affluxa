import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_IDENTITY_MAPPING, type IntegrationKeyPublic, type IntegrationRecord, type MappingConfig } from '@affluxa/shared';
import { IntegrationsListScreen, type RecentLog } from './page';
import { NewIntegrationScreen } from './new/page';
import { IntegrationDetailScreen } from './[id]/page';
import { IntegrationRequestLogsScreen } from './request-logs/page';
import { Ci4WebhookDocsScreen } from './webhook/page';
import { readinessChecks } from '@/lib/integration/integration-view';

const user = { name: 'Ada Lovelace', detail: 'admin' };
const ID = '11111111-1111-4111-8111-111111111111';
const ID2 = '22222222-2222-4222-8222-222222222222';
const BASE = 'https://admin.example/api/v1/integration';
const integration: IntegrationRecord = {
  id: ID,
  name: 'CI4 production',
  slug: 'ci4-production',
  status: 'active',
  description: 'Main CI4 buyer platform',
  ip_allowlist: ['185.21.44.10'],
  rate_limit_per_minute: 600,
  permissions: ['leads.write', 'events.write', 'health.read'],
  created_at: '2026-03-02T10:14:00.000Z',
  updated_at: '2026-11-19T08:48:00.000Z',
};
const staging: IntegrationRecord = { ...integration, id: ID2, name: 'CI4 staging', slug: 'ci4-staging', status: 'suspended', description: '' };
const log = (over: Partial<RequestLog> = {}): RequestLog => ({
  id: 'log-1',
  integration_id: ID,
  request_id: 'req_ci4_9f2c41a0',
  method: 'POST',
  path: '/v1/integration/leads',
  status_code: 200,
  outcome: 'success',
  error_code: null,
  duration_ms: 142,
  received_at: '2026-11-19T12:58:41.000Z',
  ...over,
});
type RequestLog = RecentLog & { id: string; request_id: string; method: string; path: string; error_code: string | null };
const rejected = log({ id: 'log-2', request_id: 'req_ci4_auth01', status_code: 401, outcome: 'rejected', error_code: 'AUTH', duration_ms: 4 });
const key = (over: Partial<IntegrationKeyPublic> = {}): IntegrationKeyPublic => ({
  id: 'key-row-1',
  integration_id: ID,
  key_id: 'ik_8f2a91c04d7be311',
  status: 'active',
  label: 'primary',
  last_used_at: '2026-11-19T12:58:41.000Z',
  created_at: '2026-11-19T08:48:00.000Z',
  revoked_at: null,
  ...over,
});
const noop = async () => {};
const actions = { issueKey: noop, revokeKey: noop, rotateKey: noop, mapping: noop };

describe('integrations list', () => {
  const list = (params: Record<string, string>, rows: IntegrationRecord[], logs: RecentLog[] | null = [], keyCounts: Record<string, number> | null = { [ID]: 2 }) =>
    renderToStaticMarkup(
      createElement(IntegrationsListScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', params, integrations: { ok: true, value: rows }, logs, keyCounts }),
    );

  it('renders rows, KPIs, filters and links', () => {
    const html = list({}, [integration, staging], [log(), rejected]);
    expect(html).toContain('Integrations');
    expect(html).toContain('CI4 lead ingestion credentials and mappings.');
    expect(html).toContain('CI4 production');
    expect(html).toContain('ci4-production');
    expect(html).toContain('Main CI4 buyer platform');
    expect(html).toContain('600');
    expect(html).toContain('1 failed');
    expect(html).toContain('19 Nov 2026');
    expect(html).toContain(`href="/integrations/${ID}"`);
    expect(html).toContain('href="/integrations/new"');
    expect(html).toContain('href="/integrations/webhook"');
    expect(html).toContain('href="/integrations/request-logs"');
    expect(html).toContain('href="/integrations?status=suspended"');
    expect(html).toContain('href="/integrations?status=inactive"');
    expect(html).toContain('name="q"');
    expect(html).toContain('name="pageSize"');
    expect(html).toContain('placeholder="Name or slug"');
    expect(html).toContain('View request logs');
  });

  it('keeps search, status and empty states', () => {
    expect(list({}, [])).toContain('No integrations yet');
    expect(list({}, [])).toContain('Create a CI4 integration, issue an HMAC key once, then configure field mappings.');
    expect(list({ status: 'inactive' }, [integration])).toContain('No integrations match');
    expect(list({ q: 'staging' }, [integration, staging])).not.toContain('CI4 production</b>');
    expect(list({ q: 'staging' }, [integration, staging])).toContain('CI4 staging</b>');
    // Old links with an unknown status value keep working (and show as a tab).
    expect(list({ status: 'disabled' }, [integration])).toContain('href="/integrations?status=disabled"');
    expect(list({ q: 'x', status: 'active', pageSize: '10' }, [integration])).toContain('<input type="hidden" name="status" value="active"/>');
    expect(
      renderToStaticMarkup(
        createElement(IntegrationsListScreen, {
          user,
          brand: 'AFFLUXA',
          timezone: 'UTC',
          params: {},
          integrations: { ok: false, error: 'db down' } as never,
          logs: null,
          keyCounts: null,
        }),
      ),
    ).toContain('Unable to load integrations');
  });

  it('paginates with the query kept', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ ...integration, id: `id-${i}`, name: `Int ${i}`, slug: `int-${i}` }));
    const html = list({ q: 'int', pageSize: '10' }, many, []);
    expect(html).toContain('/integrations?q=int&amp;pageSize=10&amp;page=2');
  });
});

describe('new integration', () => {
  it('renders the form fields, steps and error banner', () => {
    const html = renderToStaticMarkup(createElement(NewIntegrationScreen, { user, brand: 'AFFLUXA', error: 'slug already exists.', action: noop }));
    expect(html).toContain('New integration');
    expect(html).toContain('Register a CI4 (or other) source system for authenticated lead sync.');
    expect(html).toContain('Couldn&#x27;t create.');
    expect(html).toContain('slug already exists.');
    for (const name of ['name', 'slug', 'status', 'description', 'rate_limit_per_minute', 'ip_allowlist']) {
      expect(html).toContain(`name="${name}"`);
    }
    for (const status of ['active', 'inactive', 'suspended']) expect(html).toContain(`value="${status}"`);
    expect(html).toContain('value="120"');
    expect(html).toContain('min="1"');
    expect(html).toContain('max="10000"');
    expect(html).toContain('What happens next');
    expect(html).toContain('Create integration');
  });

  it('has no error banner by default', () => {
    expect(renderToStaticMarkup(createElement(NewIntegrationScreen, { user, brand: 'AFFLUXA', action: noop }))).not.toContain('Couldn&#x27;t create.');
  });
});

describe('integration detail', () => {
  const mappings: MappingConfig = {
    field_mappings: [{ source_path: 'lead.utm_source', target_path: 'tracking.subid2', value_type: 'string', required: true, default_value: 'none' }],
    status_mappings: [{ source_status: 'approved', target_status: 'accepted' }],
  };
  const detail = (over: Partial<Parameters<typeof IntegrationDetailScreen>[0]> = {}) =>
    renderToStaticMarkup(
      createElement(IntegrationDetailScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'UTC',
        integration,
        keys: { ok: true, value: [key(), key({ id: 'key-row-2', key_id: 'ik_old', status: 'revoked', revoked_at: '2026-11-19T08:49:00.000Z' })] },
        mappings: { ok: true, value: mappings },
        defaultMapping: false,
        logs: { ok: true, value: [log(), rejected] },
        query: {},
        issued: null,
        webhookBaseUrl: BASE,
        actions,
        ...over,
      }),
    );

  it('renders header, overview, keys, mappings and logs', () => {
    const html = detail();
    expect(html).toContain('CI4 production');
    expect(html).toContain('ci4-production');
    expect(html).toContain('Slug <span');
    expect(html).toContain(`${BASE}/leads`);
    expect(html).toContain('X-Integration-Key');
    expect(html).toContain('hash_hmac');
    expect(html).toContain('185.21.44.10');
    expect(html).toContain('health.read');
    // Keys + actions (same hidden fields as before)
    expect(html).toContain('ik_8f2a91c04d7be311');
    expect(html).toContain('Rotate');
    expect(html).toContain('Revoke');
    expect(html).toContain('name="key_row_id" value="key-row-1"');
    expect(html).not.toContain('name="key_row_id" value="key-row-2"');
    expect(html).toContain(`name="integration_id" value="${ID}"`);
    expect(html).toContain('name="label"');
    expect(html).toContain('value="primary"');
    expect(html).toContain('Issue key');
    // Mapping forms
    for (const name of ['source_path', 'target_path', 'value_type', 'required', 'default_value', 'source_status', 'target_status']) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toContain('name="kind" value="field"');
    expect(html).toContain('name="kind" value="status"');
    for (const status of ['created', 'accepted', 'filtered', 'sold', 'rejected', 'corrected']) expect(html).toContain(`value="${status}"`);
    for (const type of ['string', 'number', 'boolean', 'datetime', 'json']) expect(html).toContain(`value="${type}"`);
    expect(html).toContain('lead.utm_source');
    expect(html).toContain('tracking.subid2');
    expect(html).toContain('approved');
    expect(html).toContain('Show mapping JSON');
    expect(html).toContain('Test with a sample payload');
    expect(html).toContain('Lead as ingest would store it');
    // Logs
    expect(html).toContain('req_ci4_9f2c41a0');
    expect(html).toContain('/v1/integration/leads');
    expect(html).toContain(`href="/integrations/request-logs?integration_id=${ID}"`);
  });

  it('shows the one-time secret with copy buttons', () => {
    const html = detail({ issued: { keyId: 'ik_new', secret: 'affluxa_sk_once' } });
    expect(html).toContain('Copy this secret now — it will not be shown again.');
    expect(html).toContain('ik_new');
    expect(html).toContain('affluxa_sk_once');
    expect(html).toContain('aria-label="Copy secret"');
    expect(detail()).not.toContain('Copy this secret now');
  });

  it('never renders stored secrets', () => {
    const html = detail({ keys: { ok: true, value: [{ ...key(), secret: 'should-not-show' } as IntegrationKeyPublic] } });
    expect(html).not.toContain('should-not-show');
  });

  it('keeps banners and empty states', () => {
    expect(detail({ query: { error: 'Key not found.' } })).toContain('Key not found.');
    expect(detail({ query: { created: '1' } })).toContain('Integration created.');
    expect(detail({ query: { revoked: '1' } })).toContain('Key revoked.');
    expect(detail({ query: { mapped: '1' } })).toContain('Mapping saved.');
    expect(detail({ integration: staging })).toContain('Integration is inactive.');
    const empty = detail({ keys: { ok: true, value: [] }, logs: { ok: true, value: [] }, mappings: { ok: true, value: DEFAULT_IDENTITY_MAPPING }, defaultMapping: true });
    expect(empty).toContain('No keys');
    expect(empty).toContain('Issue an HMAC key for CI4.');
    expect(empty).toContain('No logs');
    expect(empty).toContain('Inbound authenticated requests appear here.');
    expect(empty).toContain('No custom field mappings');
    expect(empty).toContain('Default identity mapping in use');
  });

  it('opens the credentials tab after a key action', () => {
    expect(detail({ issued: { keyId: 'ik', secret: 's' } })).toMatch(/id="tab-credentials" aria-selected="true"/);
    expect(detail({ query: { mapped: '1' } })).toMatch(/id="tab-mapping" aria-selected="true"/);
    expect(detail()).toMatch(/id="tab-overview" aria-selected="true"/);
  });
});

describe('request logs', () => {
  const screen = (params: Record<string, string>, logs: Parameters<typeof IntegrationRequestLogsScreen>[0]['logs']) =>
    renderToStaticMarkup(
      createElement(IntegrationRequestLogsScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'UTC',
        params,
        logs,
        integrations: [
          { id: ID, name: 'CI4 production' },
          { id: ID2, name: 'CI4 staging' },
        ],
      }),
    );

  it('renders rows, KPIs, outcome tabs and filters', () => {
    const html = screen({}, { ok: true, value: [log(), rejected] });
    expect(html).toContain('Recent request logs');
    expect(html).toContain('Inbound CI4 integration calls. Secrets and unnecessary PII are redacted.');
    expect(html).toContain('href="/integrations"');
    expect(html).toContain('req_ci4_9f2c41a0');
    expect(html).toContain('req_ci4_auth01');
    expect(html).toContain('CI4 production');
    expect(html).toContain('401');
    expect(html).toContain('href="/integrations/request-logs?outcome=rejected"');
    expect(html).toContain('href="/integrations/request-logs?outcome=success"');
    expect(html).toContain('name="q"');
    expect(html).toContain('placeholder="Request ID, path, outcome"');
    expect(html).toContain('name="integration_id"');
    expect(html).toContain('name="pageSize"');
    expect(html).toContain('p95 time');
  });

  it('filters by outcome and search, keeps params in links', () => {
    const html = screen({ outcome: 'rejected', integration_id: ID }, { ok: true, value: [log(), rejected] });
    expect(html).not.toContain('req_ci4_9f2c41a0');
    expect(html).toContain('req_ci4_auth01');
    expect(html).toContain(`<input type="hidden" name="outcome" value="rejected"/>`);
    expect(html).toContain(`href="/integrations/request-logs?integration_id=${ID}&amp;outcome=success"`);
    expect(screen({ q: 'AUTH' }, { ok: true, value: [log(), rejected] })).not.toContain('req_ci4_9f2c41a0');
    // Legacy outcome values still filter (and get their own tab).
    expect(screen({ outcome: 'accepted' }, { ok: true, value: [log()] })).toContain('No requests match');
  });

  it('keeps empty and error states', () => {
    expect(screen({}, { ok: true, value: [] })).toContain('No requests logged');
    expect(screen({}, { ok: true, value: [] })).toContain('Inbound CI4 calls appear here.');
    const error = screen({}, { ok: false, error: 'canceling statement due to statement timeout' });
    expect(error).toContain('Unable to load request logs');
    expect(error).toContain('canceling statement due to statement timeout');
  });
});

describe('CI4 webhook docs', () => {
  const docs = (over: Partial<Parameters<typeof Ci4WebhookDocsScreen>[0]> = {}) =>
    renderToStaticMarkup(
      createElement(Ci4WebhookDocsScreen, {
        user,
        brand: 'AFFLUXA',
        webhookBaseUrl: BASE,
        urlSource: 'AFFLUXA_PUBLIC_APP_URL',
        local: false,
        readiness: {
          integrations: [{ id: ID, name: 'CI4 production' }],
          selectedId: ID,
          name: 'CI4 production',
          checks: readinessChecks({ integration, keys: [key()], mapping: { custom: false, fields: 0, statuses: 0 }, lastHealth: null }),
        },
        ...over,
      }),
    );

  it('renders the URL, endpoints, headers, payload, examples and responses', () => {
    const html = docs();
    expect(html).toContain('CI4 webhook API');
    expect(html).toContain(
      'Use version 2 from CodeIgniter 4 with an Authorization bearer key and a request timestamp.',
    );
    expect(html).toContain(BASE);
    expect(html).toContain(`${BASE}/leads`);
    expect(html).toContain('HMAC-SHA256 headers — not session cookies.');
    expect(html).toContain('/api/v2/integration/leads');
    expect(html).toContain('Authorization: Bearer');
    expect(html).toContain('server-to-server');
    expect(html).toContain('/requests/{request_id}');
    expect(html).toContain('X-Integration-Key');
    expect(html).toContain('X-Signature');
    expect(html).toContain('Idempotency-Key');
    expect(html).toContain('event_id');
    expect(html).toContain('external_lead_id');
    expect(html).toContain('evt_ci4_lead_1001_sold');
    expect(html).toContain('hash_hmac');
    expect(html).toContain('Version 1');
    expect(html).toContain('Version 2');
    expect(html).toContain('aria-label="CI4 PHP example"');
    expect(html).toContain('Responses &amp; retries');
    expect(html).toContain('Rate limit exceeded.');
    expect(html).toContain('Test a signature');
    expect(html).toContain('type="password"');
    expect(html).toContain('href="/integrations/request-logs"');
    expect(html).not.toContain('CI4 can&#x27;t reach this URL.');
  });

  it('shows readiness for the selected integration', () => {
    const html = docs();
    expect(html).toContain('3 of 4 ready');
    expect(html).toContain('name="integration"');
    expect(html).toContain(`href="/integrations/${ID}#mapping"`);
  });

  it('warns about a local base URL and handles no integrations', () => {
    const html = docs({ webhookBaseUrl: 'http://127.0.0.1:3000/api/v1/integration', urlSource: 'fallback', local: true, readiness: null });
    expect(html).toContain('CI4 can&#x27;t reach this URL.');
    expect(html).toContain('NEXT_PUBLIC_APP_URL');
    expect(html).toContain('No integrations yet');
    expect(html).toContain('href="/integrations/new"');
  });
});
