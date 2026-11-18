/**
 * Opt-in live smoke against staging Supabase.
 * Run: AFFLUXA_LIVE_STORE_TESTS=1 pnpm --filter admin exec vitest run src/lib/integration/live-m09-smoke.test.ts
 */
import { describe, expect, it } from 'vitest';
import {
  generateIntegrationSecret,
  generateKeyId,
  handleLeadSync,
  hashIntegrationSecret,
  signIntegrationRequest,
} from '@affluxa/shared';
import { createServiceClient } from '@/lib/supabase/service';
import { encryptSecret } from './secret-crypto';
import {
  resetSupabaseIntegrationStoreForTests,
  SupabaseIntegrationStore,
} from './supabase-integration-store';
import { listLeads } from '@/lib/leads/lead-service';

const live = process.env.AFFLUXA_LIVE_STORE_TESTS === '1';

describe.runIf(live)('live M09/M03 Supabase ingest smoke', () => {
  it('ingests a lead and lists it from service-role leads table', async () => {
    process.env.AFFLUXA_LIVE_STORE_TESTS = '1';
    process.env.AFFLUXA_FORCE_MEMORY_STORES = '0';
    delete process.env.AFFLUXA_FORCE_MEMORY_STORES;
    resetSupabaseIntegrationStoreForTests();

    const supabase = createServiceClient();
    const store = new SupabaseIntegrationStore(supabase);
    const integrationId = store.newId();
    const now = store.nowIso();
    const slug = `vitest-smoke-${Date.now()}`;
    const secret = generateIntegrationSecret();
    const keyId = generateKeyId();
    const keyRowId = store.newId();

    const { error: intErr } = await supabase.from('integrations').insert({
      id: integrationId,
      name: 'Vitest M09 smoke',
      slug,
      status: 'active',
      description: 'live vitest',
      ip_allowlist: [],
      rate_limit_per_minute: 120,
      permissions: ['leads.write', 'events.write', 'health.read'],
      created_at: now,
      updated_at: now,
    });
    expect(intErr).toBeNull();

    const { error: keyErr } = await supabase.from('integration_api_keys').insert({
      id: keyRowId,
      integration_id: integrationId,
      key_id: keyId,
      secret_hash: hashIntegrationSecret(secret),
      secret_encrypted: encryptSecret(secret),
      status: 'active',
      label: 'vitest',
      created_at: now,
    });
    expect(keyErr).toBeNull();

    const externalLeadId = `VITEST-${Date.now()}`;
    const payload = {
      event_id: `evt_vitest_${Date.now()}`,
      event_type: 'lead.accepted',
      occurred_at: now,
      lead: {
        external_lead_id: externalLeadId,
        campaign_id: '45',
        affiliate_id: '1025',
        status: 'accepted',
        payout: 15,
        currency: 'USD',
        region: 'California',
        country: 'US',
        tracking: { click_id: `clk_${Date.now()}` },
        fields: { email: 'vitest-smoke@example.com' },
        metadata: { source: 'vitest-live' },
      },
    };
    const rawBody = JSON.stringify(payload);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const requestId = `req_vitest_${Date.now()}`;
    const result = await handleLeadSync(store, {
      headers: {
        'x-integration-key': keyId,
        'x-request-timestamp': timestamp,
        'x-request-id': requestId,
        'x-signature': signIntegrationRequest(
          secret,
          timestamp,
          requestId,
          rawBody,
        ),
        'content-type': 'application/json',
      },
      rawBody,
      parsedBody: payload,
    });

    expect(result.status).toBeLessThan(300);

    const found = await store.findLead(integrationId, externalLeadId);
    expect(found).not.toBeNull();
    expect(found?.status).toBe('accepted');
    expect(found?.payout).toBe(15);

    const listed = await listLeads({
      external_lead_id: externalLeadId,
      integration_id: integrationId,
    });
    expect(listed.ok).toBe(true);
    if (listed.ok) {
      expect(listed.value.total).toBeGreaterThanOrEqual(1);
      expect(listed.value.items[0]?.external_lead_id).toBe(externalLeadId);
    }
  });
});
