import { describe, expect, it } from 'vitest';
import {
  affiliateCanAccessLeads,
  roleHasPermission,
  parseLeadListFilters,
} from '@affluxa/shared';
import { resetRuntimeIntegrationStoreForTests } from '@/lib/integration/runtime-store';
import { getRuntimeIntegrationStore } from '@/lib/integration/runtime-store';
import { listLeads, getLeadDetail } from './lead-service';
import { resetLeadRuntimeStoresForTests } from './lead-runtime-store';

describe('M03 admin lead service', () => {
  it('requires leads.read and never grants affiliates', () => {
    expect(roleHasPermission('admin', 'leads.read')).toBe(true);
    expect(affiliateCanAccessLeads('affiliate')).toBe(false);
  });

  it('lists and details leads from the sync read model', async () => {
    resetRuntimeIntegrationStoreForTests();
    resetLeadRuntimeStoresForTests();
    const store = getRuntimeIntegrationStore();
    const lead = {
      id: '11111111-1111-4111-8111-111111111111',
      integration_id: '22222222-2222-4222-8222-222222222222',
      external_lead_id: 'LEAD-42',
      campaign_external_id: '45',
      affiliate_external_id: '1025',
      campaign_id: null,
      affiliate_id: null,
      status: 'accepted' as const,
      region: 'California',
      country: 'US',
      payout: 10,
      currency: 'USD',
      filter_reason: null,
      tracking: { click_id: 'clk_x' },
      fields: { email: 'a@example.com' },
      metadata: {},
      source_occurred_at: '2026-11-17T10:00:00.000Z',
      accepted_at: '2026-11-17T10:00:00.000Z',
      sold_at: null,
      last_event_id: 'evt_1',
      last_event_occurred_at: '2026-11-17T10:00:00.000Z',
      created_at: '2026-11-17T09:59:00.000Z',
      updated_at: '2026-11-17T10:00:00.000Z',
    };
    store.leads.set(`${lead.integration_id}:${lead.external_lead_id}`, lead);

    const parsed = parseLeadListFilters({ q: 'LEAD-42' });
    expect(parsed.ok).toBe(true);
    const listed = await listLeads({ q: 'LEAD-42' });
    expect(listed.ok).toBe(true);
    if (listed.ok) expect(listed.value.total).toBe(1);

    const detail = await getLeadDetail(lead.id);
    expect(detail.ok).toBe(true);
    if (detail.ok) {
      expect(detail.value.fields.email).toBe('a@example.com');
      expect(detail.value.status_history).toEqual([]);
    }
  });
});
