import { describe, expect, it } from 'vitest';
import {
  generateIntegrationSecret,
  generateKeyId,
  signIntegrationRequest,
} from './integration-auth';
import {
  handleIntegrationHealth,
  handleLeadLifecycleEvent,
  handleLeadSync,
} from './integration-ingest';
import { MemoryIntegrationStore } from './integration-memory-store';
import {
  isProtectedMappingTarget,
  validateFieldMappingWrite,
} from './integration-mapping';
import { assertNoSecretsInLogPayload, redactForIntegrationLog } from './integration-redaction';
import { shouldApplyEvent } from './lead-projection';

function authHeaders(secret: string, keyId: string, requestId: string, rawBody: string) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  return {
    headers: {
      'x-integration-key': keyId,
      'x-request-timestamp': timestamp,
      'x-request-id': requestId,
      'x-signature': signIntegrationRequest(secret, timestamp, requestId, rawBody),
      'content-type': 'application/json',
    },
    timestamp,
  };
}

function seedStore() {
  const store = new MemoryIntegrationStore();
  const secret = generateIntegrationSecret();
  const keyId = generateKeyId();
  const integrationId = store.newId();
  store.seedIntegration(
    {
      id: integrationId,
      name: 'CI4 Main',
      slug: 'ci4-main',
      status: 'active',
      description: 'test',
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
  return { store, secret, keyId, integrationId };
}

describe('integration ingest pipeline', () => {
  it('accepts health checks with valid HMAC', async () => {
    const { store, secret, keyId } = seedStore();
    const rawBody = '';
    const { headers } = authHeaders(secret, keyId, 'health-1', rawBody);
    const result = await handleIntegrationHealth(store, { headers, rawBody });
    expect(result.status).toBe(200);
    expect(result.body.status).toBe('ok');
  });

  it('upserts leads and acknowledges duplicate event IDs without side-effect replay', async () => {
    const { store, secret, keyId } = seedStore();
    const payload = {
      event_id: 'evt_1',
      event_type: 'lead.accepted',
      occurred_at: '2026-11-17T10:30:00+05:30',
      lead: {
        external_lead_id: 'LEAD-100',
        campaign_id: '45',
        affiliate_id: '1025',
        status: 'accepted',
        payout: 25,
        currency: 'USD',
        tracking: {
          click_id: 'clk_1',
          rotator_id: 'ROT-1',
          destination_id: 'DEST-1',
        },
        fields: { email: 'example@example.com' },
        metadata: { source: 'ci4-main' },
      },
    };
    const rawBody = JSON.stringify(payload);
    const first = await handleLeadSync(store, {
      ...authHeaders(secret, keyId, 'req-lead-1', rawBody),
      rawBody,
      parsedBody: payload,
    });
    expect(first.status).toBe(201);
    expect(first.body.side_effects).toMatchObject({ accepted_cap: 'counted' });

    const second = await handleLeadSync(store, {
      ...authHeaders(secret, keyId, 'req-lead-2', rawBody),
      rawBody,
      parsedBody: payload,
    });
    expect(second.status).toBe(200);
    expect(second.body.action).toBe('duplicate');
    expect(store.acceptedCaps.size).toBe(1);
  });

  it('writes Affluxa campaign and affiliate from the click, and keeps CRM ids external', async () => {
    const { store, secret, keyId, integrationId } = seedStore();
    const campaignId = '22222222-2222-4222-8222-222222222222';
    const affiliateId = '33333333-3333-4333-8333-333333333333';
    store.clickAttributions.set('clk_attr', { campaign_id: campaignId, affiliate_id: affiliateId });
    const payload = {
      event_id: 'evt_attr',
      event_type: 'lead.created',
      occurred_at: '2026-11-17T10:30:00+05:30',
      lead: {
        external_lead_id: 'LEAD-ATTR',
        campaign_id: '45',
        affiliate_id: '1025',
        status: 'created',
        tracking: { click_id: 'clk_attr' },
        fields: {},
        metadata: {},
      },
    };
    const rawBody = JSON.stringify(payload);
    const created = await handleLeadSync(store, {
      ...authHeaders(secret, keyId, 'req-attr', rawBody),
      rawBody,
      parsedBody: payload,
    });
    expect(created.status).toBe(201);
    const lead = store.leads.get(`${integrationId}:LEAD-ATTR`);
    expect(lead?.campaign_id).toBe(campaignId);
    expect(lead?.affiliate_id).toBe(affiliateId);
    expect(lead?.campaign_external_id).toBe('45');
    expect(lead?.affiliate_external_id).toBe('1025');

    const again = {
      event_id: 'evt_attr_2',
      event_type: 'lead.accepted',
      occurred_at: '2026-11-17T10:40:00+05:30',
      lead: {
        external_lead_id: 'LEAD-ATTR',
        campaign_id: '99',
        affiliate_id: '1',
        status: 'accepted',
        tracking: { click_id: 'clk_missing' },
        fields: {},
        metadata: {},
      },
    };
    const againBody = JSON.stringify(again);
    const updated = await handleLeadSync(store, {
      ...authHeaders(secret, keyId, 'req-attr-2', againBody),
      rawBody: againBody,
      parsedBody: again,
    });
    expect(updated.status).toBe(200);
    const kept = [...store.leads.values()].find((row) => row.external_lead_id === 'LEAD-ATTR');
    expect(kept?.campaign_id).toBe(campaignId);
    expect(kept?.affiliate_id).toBe(affiliateId);
    expect(kept?.campaign_external_id).toBe('99');
  });

  it('counts accepted once and does not increment cap on sold', async () => {
    const { store, secret, keyId } = seedStore();
    const createPayload = {
      event_id: 'evt_create',
      event_type: 'lead.created',
      occurred_at: '2026-11-17T10:00:00+05:30',
      lead: {
        external_lead_id: 'LEAD-200',
        status: 'created',
        tracking: { rotator_id: 'ROT-1', destination_id: 'DEST-1', click_id: 'clk_2' },
        fields: {},
        metadata: {},
      },
    };
    const createBody = JSON.stringify(createPayload);
    await handleLeadSync(store, {
      ...authHeaders(secret, keyId, 'req-c', createBody),
      rawBody: createBody,
      parsedBody: createPayload,
    });

    const accepted = {
      event_id: 'evt_acc',
      event_type: 'lead.accepted',
      occurred_at: '2026-11-17T10:05:00+05:30',
      external_lead_id: 'LEAD-200',
    };
    const acceptedBody = JSON.stringify(accepted);
    const accResult = await handleLeadLifecycleEvent(store, {
      ...authHeaders(secret, keyId, 'req-a', acceptedBody),
      rawBody: acceptedBody,
      parsedBody: accepted,
    });
    expect(accResult.body.side_effects).toMatchObject({ accepted_cap: 'counted' });

    const sold = {
      event_id: 'evt_sold',
      event_type: 'lead.sold',
      occurred_at: '2026-11-17T10:10:00+05:30',
      external_lead_id: 'LEAD-200',
      payout: 30,
      currency: 'USD',
    };
    const soldBody = JSON.stringify(sold);
    const soldResult = await handleLeadLifecycleEvent(store, {
      ...authHeaders(secret, keyId, 'req-s', soldBody),
      rawBody: soldBody,
      parsedBody: sold,
    });
    expect(soldResult.body.side_effects).toMatchObject({
      accepted_cap: 'skipped',
      whatsapp: 'queued',
      payout: 'updated',
    });
    expect(store.acceptedCaps.size).toBe(1);

    const soldRetry = await handleLeadLifecycleEvent(store, {
      ...authHeaders(secret, keyId, 'req-s2', soldBody),
      rawBody: soldBody,
      parsedBody: sold,
    });
    expect(soldRetry.body.action).toBe('duplicate');
    expect(store.whatsappQueue.size).toBe(1);
  });

  it('ignores stale out-of-order events', () => {
    expect(
      shouldApplyEvent({
        currentOccurredAt: '2026-11-17T12:00:00Z',
        currentEventId: 'evt_new',
        currentStatus: 'sold',
        incomingOccurredAt: '2026-11-17T11:00:00Z',
        incomingEventId: 'evt_old',
        incomingStatus: 'accepted',
      }),
    ).toBe('stale');
  });

  it('blocks protected mapping targets and redacts secrets/PII in logs', () => {
    expect(isProtectedMappingTarget('integration_id')).toBe(true);
    expect(validateFieldMappingWrite({
      source_path: 'foo',
      target_path: 'role',
      value_type: 'string',
    }).ok).toBe(false);

    const redacted = redactForIntegrationLog({
      api_key: 'affluxa_sk_secret',
      email: 'person@example.com',
      status: 'accepted',
    });
    expect(redacted).toMatchObject({
      api_key: '[REDACTED]',
      email: '[REDACTED_PII]',
      status: 'accepted',
    });
    expect(assertNoSecretsInLogPayload(redacted)).toBe(true);
  });

  it('accepts v2 bearer auth and still validates the lead payload', async () => {
    const { store, secret } = seedStore();
    const payload = {
      event_id: 'evt_v2',
      event_type: 'lead.created',
      occurred_at: '2026-11-17T10:30:00+05:30',
      lead: {
        external_lead_id: 'LEAD-V2',
        status: 'created',
        fields: {},
        metadata: {},
      },
    };
    const rawBody = JSON.stringify(payload);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const first = await handleLeadSync(store, {
      headers: {
        authorization: `Bearer ${secret}`,
        'x-request-timestamp': timestamp,
      },
      rawBody,
      parsedBody: payload,
      authMode: 'bearer',
    });
    expect(first.status).toBe(201);
    expect(first.body.external_lead_id).toBe('LEAD-V2');
    expect(store.requestLogs.at(-1)?.path).toBe('/v2/integration/leads');

    const duplicate = await handleLeadSync(store, {
      headers: {
        authorization: `Bearer ${secret}`,
        'x-request-timestamp': timestamp,
        'x-request-id': 'retry-1',
      },
      rawBody,
      parsedBody: payload,
      authMode: 'bearer',
    });
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.action).toBe('duplicate');

    const replay = await handleLeadSync(store, {
      headers: {
        authorization: `Bearer ${secret}`,
        'x-request-timestamp': timestamp,
        'x-request-id': 'retry-1',
      },
      rawBody,
      parsedBody: payload,
      authMode: 'bearer',
    });
    expect(replay.status).toBe(401);

    const invalid = await handleLeadSync(store, {
      headers: {
        authorization: `Bearer ${secret}`,
        'x-request-timestamp': timestamp,
      },
      rawBody: '{}',
      parsedBody: {},
      authMode: 'bearer',
    });
    expect(invalid.status).toBe(422);

    const wrongSecret = await handleLeadSync(store, {
      headers: {
        authorization: 'Bearer affluxa_sk_not_the_issued_secret',
        'x-request-timestamp': timestamp,
      },
      rawBody,
      parsedBody: payload,
      authMode: 'bearer',
    });
    expect(wrongSecret.status).toBe(401);

    store.keys.forEach((key) => {
      key.status = 'revoked';
    });
    const revoked = await handleLeadSync(store, {
      headers: {
        authorization: `Bearer ${secret}`,
        'x-request-timestamp': timestamp,
      },
      rawBody,
      parsedBody: payload,
      authMode: 'bearer',
    });
    expect(revoked.status).toBe(401);
  });

  it('appends immutable filter logs for filtered projections (M03.1/M03.4)', async () => {
    const { store, secret, keyId } = seedStore();
    const payload = {
      event_id: 'evt_filter_1',
      event_type: 'lead.filtered',
      occurred_at: '2026-11-17T11:00:00+05:30',
      lead: {
        external_lead_id: 'LEAD-FILTER',
        status: 'filtered',
        filter_reason: 'region_blocked',
        fields: {},
        metadata: {},
      },
    };
    const rawBody = JSON.stringify(payload);
    const result = await handleLeadSync(store, {
      ...authHeaders(secret, keyId, 'req-filter-1', rawBody),
      rawBody,
      parsedBody: payload,
    });
    expect(result.status).toBe(201);
    expect(store.filterLogs).toHaveLength(1);
    expect(store.filterLogs[0]?.filter_reason).toBe('region_blocked');
  });
});
