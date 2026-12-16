import { describe, expect, it, vi } from 'vitest';
import {
  affiliateCanAccessLeads,
  roleHasPermission,
  parseLeadListFilters,
} from '@affluxa/shared';
import { affiliateIsHidden } from '@/lib/affiliates/partner-scope';
import { resetRuntimeIntegrationStoreForTests } from '@/lib/integration/runtime-store';
import { getRuntimeIntegrationStore } from '@/lib/integration/runtime-store';
import { listLeads, getLeadDetail, updateLeadPayout } from './lead-service';
import { resetLeadRuntimeStoresForTests } from './lead-runtime-store';

vi.mock('@/lib/affiliates/partner-scope', async () => {
  const actual = await vi.importActual<typeof import('@/lib/affiliates/partner-scope')>('@/lib/affiliates/partner-scope');
  return { ...actual, affiliateIsHidden: vi.fn(actual.affiliateIsHidden) };
});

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

  it('returns the missing prime requirements when an employee opens an unassigned lead', async () => {
    resetRuntimeIntegrationStoreForTests();
    resetLeadRuntimeStoresForTests();
    vi.mocked(affiliateIsHidden).mockResolvedValue(true);
    const lead = {
      id: '1ad0e37d-e4b8-4763-b2a2-defbf047bb1d',
      integration_id: '22222222-2222-4222-8222-222222222222',
      external_lead_id: '4002-f070-fbd1-42bd',
      campaign_external_id: '1410',
      affiliate_external_id: '1006',
      campaign_id: null as string | null,
      affiliate_id: null as string | null,
      status: 'rejected' as const,
      region: null,
      country: null,
      payout: null,
      currency: null,
      filter_reason: null,
      tracking: { click_id: 'clk_short' },
      fields: { email: 'hidden@example.com' },
      metadata: {},
      source_occurred_at: null,
      accepted_at: null,
      sold_at: null,
      last_event_id: null,
      last_event_occurred_at: null,
      created_at: '2026-12-08T02:55:35.265Z',
      updated_at: '2026-12-08T02:55:35.265Z',
    };
    getRuntimeIntegrationStore().leads.set(lead.id, lead);

    const detail = await getLeadDetail(lead.id);
    expect(detail.ok).toBe(false);
    if (!detail.ok) {
      expect(detail.status).toBe(422);
      expect(detail.gap?.external_lead_id).toBe('4002-f070-fbd1-42bd');
      expect(detail.gap?.missing.map((item) => item.label)).toEqual(['Partner', 'Campaign', 'Matching click']);
      expect(JSON.stringify(detail.gap)).not.toContain('hidden@example.com');
    }

    lead.affiliate_id = '33333333-3333-4333-8333-333333333333';
    const hidden = await getLeadDetail(lead.id);
    expect(hidden.ok).toBe(false);
    if (!hidden.ok) expect(hidden.status).toBe(404);
    vi.mocked(affiliateIsHidden).mockReset();
  });

  it('replaces a lead payout and appends history plus a payout event', async () => {
    resetRuntimeIntegrationStoreForTests();
    resetLeadRuntimeStoresForTests();
    const store = getRuntimeIntegrationStore();
    const lead = {
      id: '11111111-1111-4111-8111-111111111111',
      integration_id: '22222222-2222-4222-8222-222222222222',
      external_lead_id: 'LEAD-42',
      campaign_external_id: null,
      affiliate_external_id: null,
      campaign_id: null,
      affiliate_id: null,
      status: 'sold' as const,
      region: null,
      country: null,
      payout: 1,
      currency: 'USD',
      filter_reason: null,
      tracking: { click_id: 'clk_x' },
      fields: {},
      metadata: {},
      source_occurred_at: '2026-11-17T10:00:00.000Z',
      accepted_at: null,
      sold_at: '2026-11-17T10:00:00.000Z',
      last_event_id: 'evt_1',
      last_event_occurred_at: '2026-11-17T10:00:00.000Z',
      created_at: '2026-11-17T09:59:00.000Z',
      updated_at: '2026-11-17T10:00:00.000Z',
    };
    store.leads.set(`${lead.integration_id}:${lead.external_lead_id}`, lead);

    const same = await updateLeadPayout(lead.id, { payout: '1', currency: 'USD', note: '' }, 'admin-1');
    expect(same.ok).toBe(false);

    const updated = await updateLeadPayout(
      lead.id,
      { payout: '0.75', currency: 'usd', note: '75% of $1 revenue' },
      'admin-1',
    );
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.value).toEqual({ payout: 0.75, currency: 'USD' });

    const detail = await getLeadDetail(lead.id);
    expect(detail.ok).toBe(true);
    if (!detail.ok) return;
    expect(detail.value.payout).toBe(0.75);
    expect(detail.value.currency).toBe('USD');
    expect(detail.value.payout_history).toHaveLength(1);
    expect(detail.value.payout_history[0]?.payout).toBe(0.75);
    expect(detail.value.payout_history[0]?.event_id.startsWith('admin-payout-')).toBe(true);

    const event = await store.findEvent(lead.integration_id, detail.value.payout_history[0]!.event_id);
    expect(event?.event_type).toBe('lead.payout_updated');
    expect(event?.payload_redacted).toMatchObject({
      source: 'admin',
      previous_payout: 1,
      payout: 0.75,
      note: '75% of $1 revenue',
    });
  });
});
