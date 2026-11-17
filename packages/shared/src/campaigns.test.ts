import { describe, expect, it } from 'vitest';
import {
  canTransitionCampaignStatus,
  sanitizeCampaignSearch,
  validateCampaignWrite,
} from './campaigns';

describe('campaign validation', () => {
  it('accepts a valid campaign payload', () => {
    const result = validateCampaignWrite({
      name: 'US Auto CPL',
      vertical: 'Finance',
      category: 'Auto',
      status: 'draft',
      payout_amount: 25.5,
      payout_currency: 'usd',
      payout_model: 'CPL',
      daily_cap: 100,
      total_cap: 1000,
      allowed_regions: ['us', 'CA'],
      external_campaign_id: 'CI4-C-9',
      availability_notes: 'Weekdays only',
      starts_at: '2026-11-17T00:00:00.000Z',
      ends_at: '2026-12-01T00:00:00.000Z',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.payout_currency).toBe('USD');
      expect(result.value.allowed_regions).toEqual(['US', 'CA']);
    }
  });

  it('rejects invalid currency, regions, caps and window', () => {
    expect(validateCampaignWrite({ name: 'X', payout_currency: 'US' }).ok).toBe(false);
    expect(
      validateCampaignWrite({ name: 'X', allowed_regions: ['USA'] }).ok,
    ).toBe(false);
    expect(
      validateCampaignWrite({ name: 'X', daily_cap: 10, total_cap: 5 }).ok,
    ).toBe(false);
    expect(
      validateCampaignWrite({
        name: 'X',
        starts_at: '2026-12-01T00:00:00.000Z',
        ends_at: '2026-11-01T00:00:00.000Z',
      }).ok,
    ).toBe(false);
  });

  it('enforces lifecycle transitions', () => {
    expect(canTransitionCampaignStatus('draft', 'active')).toBe(true);
    expect(canTransitionCampaignStatus('active', 'paused')).toBe(true);
    expect(canTransitionCampaignStatus('archived', 'active')).toBe(false);
    expect(canTransitionCampaignStatus('draft', 'paused')).toBe(false);
  });

  it('sanitizes search metacharacters', () => {
    expect(sanitizeCampaignSearch('auto%,other')).toBe('auto other');
  });
});
