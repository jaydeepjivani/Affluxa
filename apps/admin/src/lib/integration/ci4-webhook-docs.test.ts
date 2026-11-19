import { describe, expect, it } from 'vitest';
import {
  buildCi4PhpSnippet,
  CI4_AUTH_HEADERS,
  CI4_INTEGRATION_BASE_PATH,
  CI4_LEAD_SYNC_PAYLOAD_EXAMPLE,
  CI4_WEBHOOK_ENDPOINTS,
  resolveCi4WebhookBaseUrl,
} from './ci4-webhook-docs';
import { validateLeadSyncPayload } from '@affluxa/shared';

describe('CI4 webhook docs contract', () => {
  it('resolves public base URL from AFFLUXA_PUBLIC_APP_URL first', () => {
    expect(
      resolveCi4WebhookBaseUrl({
        AFFLUXA_PUBLIC_APP_URL: 'https://leads.adafftech.com/',
        NEXT_PUBLIC_APP_URL: 'http://127.0.0.1:3000',
      }),
    ).toBe(`https://leads.adafftech.com${CI4_INTEGRATION_BASE_PATH}`);
  });

  it('falls back to NEXT_PUBLIC_APP_URL then localhost', () => {
    expect(
      resolveCi4WebhookBaseUrl({
        NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
      }),
    ).toBe(`http://localhost:3000${CI4_INTEGRATION_BASE_PATH}`);
    expect(resolveCi4WebhookBaseUrl({})).toBe(
      `http://127.0.0.1:3000${CI4_INTEGRATION_BASE_PATH}`,
    );
  });

  it('documents HMAC headers and primary POST /leads endpoint', () => {
    const names = CI4_AUTH_HEADERS.map((header) => header.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'X-Integration-Key',
        'X-Request-Timestamp',
        'X-Request-Id',
        'X-Signature',
      ]),
    );
    expect(CI4_WEBHOOK_ENDPOINTS.some((e) => e.method === 'POST' && e.path === '/leads')).toBe(
      true,
    );
  });

  it('keeps the published lead sync example valid against the ingest schema', () => {
    const result = validateLeadSyncPayload(CI4_LEAD_SYNC_PAYLOAD_EXAMPLE);
    expect(result.ok).toBe(true);
  });

  it('embeds the resolved webhook URL in the PHP snippet', () => {
    const base = 'https://leads.example.com/api/v1/integration';
    const snippet = buildCi4PhpSnippet(base);
    expect(snippet).toContain(`$baseUrl = '${base}';`);
    expect(snippet).toContain('X-Signature');
    expect(snippet).toContain("hash_hmac('sha256'");
  });
});
