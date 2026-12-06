import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  generateIntegrationSecret,
  generateKeyId,
  signIntegrationRequest,
} from '@affluxa/shared';
import { integrationLeadSync } from './ingest-http';
import {
  getRuntimeIntegrationStore,
  resetRuntimeIntegrationStoreForTests,
} from './runtime-store';
import {
  CI4_LEAD_SYNC_PAYLOAD_EXAMPLE,
  resolveCi4WebhookBaseUrl,
} from './ci4-webhook-docs';

describe('CI4 webhook HTTP ingest smoke', () => {
  it('accepts documented HMAC headers + payload via POST /api/v1/integration/leads', async () => {
    process.env.AFFLUXA_FORCE_MEMORY_STORES = '1';
    resetRuntimeIntegrationStoreForTests();
    const store = getRuntimeIntegrationStore();
    const secret = generateIntegrationSecret();
    const keyId = generateKeyId();
    const integrationId = store.newId();
    store.seedIntegration(
      {
        id: integrationId,
        name: 'CI4 HTTP Smoke',
        slug: `ci4-http-${Date.now()}`,
        status: 'active',
        description: 'http smoke',
        ip_allowlist: [],
        rate_limit_per_minute: 120,
        permissions: ['leads.write', 'events.write', 'health.read'],
        created_at: store.nowIso(),
        updated_at: store.nowIso(),
      },
      {
        key_id: keyId,
        integration_id: integrationId,
        secret,
        status: 'active',
      },
    );

    const payload = {
      ...CI4_LEAD_SYNC_PAYLOAD_EXAMPLE,
      event_id: `evt_http_${Date.now()}`,
      lead: {
        ...CI4_LEAD_SYNC_PAYLOAD_EXAMPLE.lead,
        external_lead_id: `ci4-http-${Date.now()}`,
      },
    };
    const rawBody = JSON.stringify(payload);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const requestId = `req_http_${Date.now()}`;
    const signature = signIntegrationRequest(secret, timestamp, requestId, rawBody);

    const request = new Request('http://127.0.0.1:3000/api/v1/integration/leads', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-integration-key': keyId,
        'x-request-timestamp': timestamp,
        'x-request-id': requestId,
        'x-signature': signature,
        'idempotency-key': payload.event_id,
      },
      body: rawBody,
    });

    const response = await integrationLeadSync(request);
    const body = await response.json();
    const found = await store.findLead(integrationId, payload.lead.external_lead_id);

    const evidence = {
      ok: response.status < 300 && Boolean(found),
      http_status: response.status,
      response_body: body,
      webhook_base_url: resolveCi4WebhookBaseUrl({ NEXT_PUBLIC_APP_URL: 'http://127.0.0.1:3000' }),
      webhook_url: 'http://127.0.0.1:3000/api/v1/integration/leads',
      headers: {
        'X-Integration-Key': keyId,
        'X-Request-Timestamp': timestamp,
        'X-Request-Id': requestId,
        'X-Signature': '<hmac>',
        'Idempotency-Key': payload.event_id,
      },
      stored_external_lead_id: found?.external_lead_id ?? null,
      stored_status: found?.status ?? null,
    };

    mkdirSync('/opt/cursor/artifacts', { recursive: true });
    writeFileSync(
      '/opt/cursor/artifacts/ci4-webhook-ingest-smoke.json',
      JSON.stringify(evidence, null, 2),
    );

    expect(response.status).toBeLessThan(300);
    expect(found?.external_lead_id).toBe(payload.lead.external_lead_id);
    expect(found?.status).toBe('created');
  });

  it('accepts bearer Authorization plus timestamp via POST /api/v2/integration/leads', async () => {
    process.env.AFFLUXA_FORCE_MEMORY_STORES = '1';
    resetRuntimeIntegrationStoreForTests();
    const store = getRuntimeIntegrationStore();
    const secret = generateIntegrationSecret();
    const keyId = generateKeyId();
    const integrationId = store.newId();
    store.seedIntegration(
      {
        id: integrationId,
        name: 'CI4 HTTP Smoke v2',
        slug: `ci4-http-v2-${Date.now()}`,
        status: 'active',
        description: 'http smoke v2',
        ip_allowlist: [],
        rate_limit_per_minute: 120,
        permissions: ['leads.write', 'events.write', 'health.read'],
        created_at: store.nowIso(),
        updated_at: store.nowIso(),
      },
      {
        key_id: keyId,
        integration_id: integrationId,
        secret,
        status: 'active',
      },
    );

    const payload = {
      ...CI4_LEAD_SYNC_PAYLOAD_EXAMPLE,
      event_id: `evt_http_v2_${Date.now()}`,
      lead: {
        ...CI4_LEAD_SYNC_PAYLOAD_EXAMPLE.lead,
        external_lead_id: `ci4-http-v2-${Date.now()}`,
      },
    };
    const rawBody = JSON.stringify(payload);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const request = new Request('http://127.0.0.1:3000/api/v2/integration/leads', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${secret}`,
        'x-request-timestamp': timestamp,
        'idempotency-key': payload.event_id,
      },
      body: rawBody,
    });

    const response = await integrationLeadSync(request, 'bearer');
    const body = await response.json();
    const found = await store.findLead(integrationId, payload.lead.external_lead_id);

    mkdirSync('/opt/cursor/artifacts', { recursive: true });
    writeFileSync(
      '/opt/cursor/artifacts/ci4-webhook-v2-ingest-smoke.json',
      JSON.stringify(
        {
          ok: response.status < 300 && Boolean(found),
          http_status: response.status,
          response_body: body,
          webhook_url: 'http://127.0.0.1:3000/api/v2/integration/leads',
          headers: {
            Authorization: 'Bearer <integration secret>',
            'X-Request-Timestamp': timestamp,
            'Idempotency-Key': payload.event_id,
          },
          stored_external_lead_id: found?.external_lead_id ?? null,
          stored_status: found?.status ?? null,
        },
        null,
        2,
      ),
    );

    expect(response.status).toBe(201);
    expect(body.external_lead_id).toBe(payload.lead.external_lead_id);
    expect(found?.status).toBe('created');
  });
});
