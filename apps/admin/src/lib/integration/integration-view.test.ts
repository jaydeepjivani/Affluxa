import { describe, expect, it } from 'vitest';
import { DEFAULT_IDENTITY_MAPPING, validateIntegrationWrite, type MappingConfig } from '@affluxa/shared';
import {
  SAMPLE_LEAD_PAYLOAD,
  durationLabel,
  integrationPayloadFromForm,
  mappedRows,
  readinessChecks,
  requestLogStats,
  signingString,
  slugify,
  splitIpList,
  statusCodeTone,
  tabValues,
  overlayMappedLead,
  testMappingSample,
  webhookUrlSource,
} from './integration-view';

const form = (values: Record<string, string>) => (name: string) => (name in values ? values[name] : null);

describe('integrationPayloadFromForm', () => {
  it('builds the same payload the create action always sent', () => {
    expect(
      integrationPayloadFromForm(
        form({ name: 'CI4', slug: 'ci4-prod', status: 'inactive', description: 'd', rate_limit_per_minute: '600', ip_allowlist: ' 203.0.113.10, ,198.51.100.0/24 ' }),
      ),
    ).toEqual({
      name: 'CI4',
      slug: 'ci4-prod',
      status: 'inactive',
      description: 'd',
      rate_limit_per_minute: 600,
      ip_allowlist: ['203.0.113.10', '198.51.100.0/24'],
    });
  });

  it('applies the same defaults for missing fields', () => {
    expect(integrationPayloadFromForm(form({}))).toEqual({
      name: '',
      slug: '',
      status: 'active',
      description: '',
      rate_limit_per_minute: 120,
      ip_allowlist: [],
    });
  });

  it('lets the shared validator accept uppercase slugs (server lowercases them)', () => {
    const payload = integrationPayloadFromForm(form({ name: 'X', slug: 'CI4-Prod', rate_limit_per_minute: '120' }));
    expect(validateIntegrationWrite(payload).ok).toBe(true);
  });
});

describe('small helpers', () => {
  it('slugifies names', () => {
    expect(slugify('CI4 Production · Ümlaut!')).toBe('ci4-production-umlaut');
    expect(slugify('  --  ')).toBe('');
    expect(slugify('a'.repeat(80)).length).toBe(64);
  });

  it('splits IP lists', () => {
    expect(splitIpList('a, b,,c ')).toEqual(['a', 'b', 'c']);
  });

  it('formats durations and status tones', () => {
    expect(durationLabel(142)).toBe('142 ms');
    expect(durationLabel(2004)).toBe('2.0 s');
    expect(durationLabel(null)).toBe('—');
    expect(statusCodeTone(200)).toBe('tone-active');
    expect(statusCodeTone(401)).toBe('tone-bad');
    expect(statusCodeTone(500)).toBe('tone-paused');
  });

  it('keeps unknown filter values as their own tab', () => {
    expect(tabValues(['a', 'b'], undefined)).toEqual(['', 'a', 'b']);
    expect(tabValues(['a', 'b'], 'legacy')).toEqual(['', 'a', 'b', 'legacy']);
  });

  it('builds the signing string', () => {
    expect(signingString('1732012800', 'req_1', '{}')).toBe('1732012800.req_1.{}');
  });

  it('summarises request logs', () => {
    const stats = requestLogStats([
      { outcome: 'success', duration_ms: 10, status_code: 200 },
      { outcome: 'rejected', duration_ms: 20, status_code: 401 },
      { outcome: 'error', duration_ms: 2000, status_code: 500 },
      { outcome: 'duplicate', duration_ms: 5, status_code: 200 },
    ]);
    expect(stats.total).toBe(4);
    expect(stats.failed).toBe(2);
    expect(stats.counts.duplicate).toBe(1);
    expect(stats.p95).toBe(2000);
    expect(requestLogStats([]).p95).toBeNull();
  });
});

describe('webhookUrlSource', () => {
  it('reports the env var used and local fallbacks', () => {
    expect(webhookUrlSource({ AFFLUXA_PUBLIC_APP_URL: 'https://admin.example' }, 'https://admin.example/api/v1/integration')).toEqual({
      source: 'AFFLUXA_PUBLIC_APP_URL',
      local: false,
    });
    expect(webhookUrlSource({ NEXT_PUBLIC_APP_URL: 'http://localhost:3000' }, 'http://localhost:3000/api/v1/integration')).toEqual({
      source: 'NEXT_PUBLIC_APP_URL',
      local: true,
    });
    expect(webhookUrlSource({}, 'http://127.0.0.1:3000/api/v1/integration')).toEqual({ source: 'fallback', local: true });
  });
});

describe('readinessChecks', () => {
  const integration = { id: 'int-1', slug: 'ci4', status: 'active' as const };

  it('passes when everything is configured', () => {
    const checks = readinessChecks({
      integration,
      keys: [{ status: 'active' }, { status: 'revoked' }],
      mapping: { custom: true, fields: 3, statuses: 1 },
      lastHealth: '19 Nov 2026, 12:47',
    });
    expect(checks.every((c) => c.ok)).toBe(true);
    expect(checks[1].detail).toContain('1 active');
  });

  it('flags what is missing with links to fix it', () => {
    const checks = readinessChecks({ integration: { ...integration, status: 'suspended' }, keys: [], mapping: { custom: false, fields: 0, statuses: 0 }, lastHealth: null });
    // The default identity mapping works, so only the mapping check passes; unknown mappings fail.
    expect(checks.filter((c) => c.ok).map((c) => c.title)).toEqual(['Field mappings']);
    expect(readinessChecks({ integration, keys: [], mapping: null, lastHealth: null })[2].ok).toBe(false);
    expect(checks[0].detail).toContain('Integration is inactive.');
    expect(checks[1].href).toBe('/integrations/int-1#credentials');
    expect(checks[2].href).toBe('/integrations/int-1#mapping');
    expect(checks[3].href).toBe('/integrations/request-logs?integration_id=int-1');
  });
});

describe('overlayMappedLead', () => {
  it('applies only what ingest applies', () => {
    const lead = { external_lead_id: 'L1', status: 'created', payout: 10, tracking: { click_id: 'c1' }, fields: { a: 1 } };
    const { lead: stored, ignored } = overlayMappedLead(lead, {
      status: 'approved',
      payout: '12',
      sold_at: '2026-11-20',
      tracking: { subid: 'x', empty: '' },
      fields: { b: 2 },
      region: 'NH',
    });
    expect(stored).toMatchObject({ external_lead_id: 'L1', status: 'created', payout: 10, region: 'NH', tracking: { click_id: 'c1', subid: 'x' }, fields: { a: 1, b: 2 } });
    expect(ignored).toEqual(['status (not a canonical status)', 'payout (not a number)', 'sold_at']);
    expect(overlayMappedLead(lead, { status: 'sold' }).lead.status).toBe('sold');
  });
});

describe('testMappingSample', () => {
  it('maps the sample with the identity mapping when none are configured', () => {
    const result = testMappingSample(SAMPLE_LEAD_PAYLOAD, { field_mappings: [], status_mappings: [] }, DEFAULT_IDENTITY_MAPPING);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.external_lead_id).toBe('ci4-lead-1001');
      expect(mappedRows(result.value).find((r) => r.key === 'tracking')?.value).toContain('clk_abc');
    }
  });

  it('reports JSON, validation and mapping errors like the ingest route', () => {
    expect(testMappingSample('{', DEFAULT_IDENTITY_MAPPING, DEFAULT_IDENTITY_MAPPING)).toMatchObject({ ok: false, code: 'JSON' });
    expect(testMappingSample('{}', DEFAULT_IDENTITY_MAPPING, DEFAULT_IDENTITY_MAPPING)).toMatchObject({ ok: false, code: 'VALIDATION' });
    const strict: MappingConfig = {
      field_mappings: [{ source_path: 'lead.metadata.missing', target_path: 'region', value_type: 'string', required: true, default_value: null }],
      status_mappings: [],
    };
    expect(testMappingSample(SAMPLE_LEAD_PAYLOAD, strict, DEFAULT_IDENTITY_MAPPING)).toMatchObject({
      ok: false,
      code: 'MAPPING',
      error: 'Missing required source path: lead.metadata.missing',
    });
  });
});
