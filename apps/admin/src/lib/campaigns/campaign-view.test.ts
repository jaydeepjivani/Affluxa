import { describe, expect, it } from 'vitest';
import { nextStatuses, parseRegionsPreview, payoutLabel, runWindow } from './campaign-view';
import { campaignPayloadFromForm } from './campaign-payload';

const now = new Date('2026-11-20T12:00:00Z');

describe('campaign view helpers', () => {
  it('lists only allowed next statuses', () => {
    expect(nextStatuses('draft')).toEqual(['active', 'archived']);
    expect(nextStatuses('active')).toEqual(['paused', 'archived']);
    expect(nextStatuses('paused')).toEqual(['active', 'archived']);
    expect(nextStatuses('archived')).toEqual([]);
  });

  it('describes the run window', () => {
    expect(runWindow({ status: 'active', starts_at: null, ends_at: null }, now).state).toBe('Live');
    expect(runWindow({ status: 'active', starts_at: null, ends_at: '2026-11-25T12:00:00Z' }, now).state).toBe('Live · 5 days left');
    expect(runWindow({ status: 'active', starts_at: '2026-11-23T12:00:00Z', ends_at: null }, now).state).toBe('Starts in 3 days');
    expect(runWindow({ status: 'active', starts_at: null, ends_at: '2026-11-01T00:00:00Z' }, now).state).toBe('Ended');
    expect(runWindow({ status: 'paused', starts_at: null, ends_at: null }, now).state).toBe('Paused');
    expect(runWindow({ status: 'draft', starts_at: null, ends_at: null }, now).state).toBe('Not live (draft)');
    expect(runWindow({ status: 'archived', starts_at: null, ends_at: null }, now).state).toBe('Archived');
  });

  it('previews regions like the server parser', () => {
    expect(parseRegionsPreview('nl, de  GB,nl')).toEqual({ codes: ['NL', 'DE', 'GB'], invalid: [] });
    expect(parseRegionsPreview('NLD, x')).toEqual({ codes: [], invalid: ['NLD', 'x'] });
    expect(payoutLabel({ payout_amount: 30, payout_currency: 'EUR', payout_model: 'CPA' })).toBe('30.00 EUR · CPA');
  });

  it('builds the same payload the actions always built', () => {
    const fd = new FormData();
    fd.set('name', 'Solar');
    fd.set('payout_amount', '');
    fd.set('allowed_regions', 'NL');
    expect(campaignPayloadFromForm(fd)).toEqual({
      name: 'Solar',
      vertical: null,
      category: null,
      status: 'draft',
      payout_amount: null,
      payout_currency: 'USD',
      payout_model: 'CPL',
      daily_cap: null,
      total_cap: null,
      allowed_regions: 'NL',
      external_campaign_id: null,
      availability_notes: '',
      starts_at: null,
      ends_at: null,
      tracking_domain_id: null,
      hostname: '',
    });
  });
});
