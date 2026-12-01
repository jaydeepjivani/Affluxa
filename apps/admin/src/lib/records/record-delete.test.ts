import { beforeEach, describe, expect, it } from 'vitest';
import type { LeadProjection } from '@affluxa/shared';
import { resetAuditMemoryForTests } from '@/lib/audit/audit-service';
import { getRuntimeIntegrationStore } from '@/lib/integration/runtime-store';
import { getFinanceRuntimeStore } from '@/lib/finance/runtime-store';
import { getPostbackConfigStore } from '@/lib/leads/lead-runtime-store';
import { deleteRecord, getDeletableResource } from './record-delete';

const actor = {
  id: '11111111-1111-4111-8111-111111111111',
  role: 'admin' as const,
  affiliate_id: null,
};

const lead = {
  id: '22222222-2222-4222-8222-222222222222',
  integration_id: '33333333-3333-4333-8333-333333333333',
  external_lead_id: 'EXT-1',
  campaign_external_id: null,
  affiliate_external_id: null,
  campaign_id: null,
  affiliate_id: null,
  status: 'sold',
  region: 'NL',
  country: 'NL',
  payout: 10,
  currency: 'EUR',
  filter_reason: null,
  tracking: {},
  fields: {},
  metadata: {},
  source_occurred_at: null,
  accepted_at: null,
  sold_at: null,
  last_event_id: null,
  last_event_occurred_at: null,
  created_at: '2026-11-01T00:00:00.000Z',
  updated_at: '2026-11-01T00:00:00.000Z',
} satisfies LeadProjection;

describe('deleteRecord', () => {
  beforeEach(() => {
    resetAuditMemoryForTests();
    getRuntimeIntegrationStore().leads.clear();
    getPostbackConfigStore().clear();
    getFinanceRuntimeStore().reset();
  });

  it('covers every requested module', () => {
    for (const key of [
      'affiliates',
      'campaigns',
      'landing-pages',
      'assignments',
      'parameter-profiles',
      'parameter-mappings',
      'leads',
      'rotators',
      'rotator-destinations',
      'tracking-links',
      'postbacks',
      'postback-logs',
      'integrations',
      'integration-keys',
      'integration-request-logs',
      'message-templates',
      'message-rules',
      'message-logs',
      'message-queue',
      'invoices',
      'payments',
      'audit-logs',
    ]) {
      expect(getDeletableResource(key)?.action).toMatch(/\.delete$/);
    }
  });

  it('removes a lead and writes an audit log', async () => {
    getRuntimeIntegrationStore().leads.set(lead.id, lead);
    const result = await deleteRecord('leads', lead.id, actor, { name: 'EXT-1' });
    expect(result.ok).toBe(true);
    expect(getRuntimeIntegrationStore().leads.size).toBe(0);
    const again = await deleteRecord('leads', lead.id, actor);
    expect(again.ok).toBe(false);
    expect(globalThis.__affluxaAuditMemoryLogs?.[0]?.action).toBe('lead.delete');
    expect(globalThis.__affluxaAuditMemoryLogs?.[0]?.resource_id).toBe(lead.id);
  });

  it('refuses an affiliate who lacks the permission', async () => {
    getRuntimeIntegrationStore().leads.set(lead.id, lead);
    const result = await deleteRecord('leads', lead.id, {
      ...actor,
      role: 'affiliate',
      affiliate_id: '44444444-4444-4444-8444-444444444444',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(403);
    expect(getRuntimeIntegrationStore().leads.size).toBe(1);
  });
});
