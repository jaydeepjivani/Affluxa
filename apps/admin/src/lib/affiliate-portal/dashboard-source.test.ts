import { describe, expect, it } from 'vitest';
import { toDashboardLead } from './dashboard-source';

describe('dashboard lead projection', () => {
  it('keeps the landing url and drops customer fields', () => {
    const lead = toDashboardLead({
      affiliate_id: '11111111-1111-4111-8111-111111111111',
      campaign_id: '33333333-3333-4333-8333-333333333333',
      status: 'sold',
      payout: '12.50',
      currency: 'USD',
      tracking: { subid1: 'alpha' },
      fields: { lp_url: 'https://offer.example/roof?x=1', phone: '555', email: 'a@b.c' },
      source_occurred_at: '2026-12-11T08:00:00.000Z',
      accepted_at: null,
      sold_at: '2026-12-11T08:02:00.000Z',
      created_at: '2026-12-11T08:00:00.000Z',
    });
    expect(lead?.payout).toBe(12.5);
    expect(lead?.fields).toEqual({ lp_url: 'https://offer.example/roof?x=1' });
    expect(JSON.stringify(lead)).not.toContain('555');
    expect(JSON.stringify(lead)).not.toContain('a@b.c');
  });

  it('skips a row without a known status', () => {
    expect(toDashboardLead({ affiliate_id: 'a', status: 'nope', created_at: '2026-12-11T00:00:00.000Z' })).toBeNull();
  });
});
