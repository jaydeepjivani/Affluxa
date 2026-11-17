import { describe, expect, it } from 'vitest';
import {
  assertNoAffiliateLeadApiPath,
  filterLeadsInMemory,
  parseLeadListFilters,
  safeDynamicFieldEntries,
  sanitizeLeadSearch,
} from './lead-admin';
import type { LeadProjection } from './lead-projection';
import { affiliateCanAccessLeads, roleHasPermission } from './permissions';

function sampleLead(overrides: Partial<LeadProjection> = {}): LeadProjection {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    integration_id: '22222222-2222-4222-8222-222222222222',
    external_lead_id: 'LEAD-100',
    campaign_external_id: '45',
    affiliate_external_id: '1025',
    campaign_id: '33333333-3333-4333-8333-333333333333',
    affiliate_id: '44444444-4444-4444-8444-444444444444',
    status: 'accepted',
    region: 'California',
    country: 'US',
    payout: 25,
    currency: 'USD',
    filter_reason: null,
    tracking: { click_id: 'clk_1', subid: 'facebook' },
    fields: { first_name: 'Ada', nested: { a: 1 } },
    metadata: {},
    source_occurred_at: '2026-11-17T10:30:00.000Z',
    accepted_at: '2026-11-17T10:30:00.000Z',
    sold_at: null,
    last_event_id: 'evt_1',
    last_event_occurred_at: '2026-11-17T10:30:00.000Z',
    created_at: '2026-11-17T10:29:00.000Z',
    updated_at: '2026-11-17T10:30:00.000Z',
    ...overrides,
  };
}

describe('M03 lead admin read model', () => {
  it('denies affiliate lead permissions (ADR-002)', () => {
    expect(roleHasPermission('affiliate', 'leads.read')).toBe(false);
    expect(roleHasPermission('affiliate', 'leads.manage')).toBe(false);
    expect(affiliateCanAccessLeads('affiliate')).toBe(false);
    expect(affiliateCanAccessLeads('admin')).toBe(true);
  });

  it('sanitizes search and rejects invalid filters', () => {
    expect(sanitizeLeadSearch("a%_b,(x)'")).toBe('a b x');
    expect(parseLeadListFilters({ status: 'nope' }).ok).toBe(false);
    expect(parseLeadListFilters({ campaign_id: 'bad' }).ok).toBe(false);
    expect(parseLeadListFilters({ country: 'USA' }).ok).toBe(false);
    const ok = parseLeadListFilters({
      status: 'accepted',
      country: 'us',
      q: 'LEAD',
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.value.country).toBe('US');
      expect(ok.value.q).toBe('LEAD');
    }
  });

  it('filters and paginates leads in memory', () => {
    const leads = [
      sampleLead(),
      sampleLead({
        id: '55555555-5555-4555-8555-555555555555',
        external_lead_id: 'LEAD-200',
        status: 'sold',
        source_occurred_at: '2026-11-16T10:00:00.000Z',
      }),
    ];
    const parsed = parseLeadListFilters({ status: 'accepted', pageSize: 10 });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const page = filterLeadsInMemory(leads, parsed.value);
    expect(page.total).toBe(1);
    expect(page.items[0]?.external_lead_id).toBe('LEAD-100');
  });

  it('renders dynamic fields safely and blocks affiliate lead API paths', () => {
    const entries = safeDynamicFieldEntries({
      first_name: 'Ada',
      nested: { a: 1 },
    });
    expect(entries.find((e) => e.key === 'nested')?.value).toBe('{"a":1}');
    expect(assertNoAffiliateLeadApiPath('/api/affiliate/leads')).toBe(false);
    expect(assertNoAffiliateLeadApiPath('/api/leads')).toBe(true);
  });
});
