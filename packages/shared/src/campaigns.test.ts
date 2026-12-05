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
      hostname: 'CRM.adtekneka.com',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.payout_currency).toBe('USD');
      expect(result.value.allowed_regions).toEqual(['US', 'CA']);
      expect(result.value.hostname).toBe('crm.adtekneka.com');
    }
  });

  it('rejects invalid currency, regions, caps and window', () => {
    const host = { hostname: 'leads.adafftech.com' };
    expect(validateCampaignWrite({ name: 'X', ...host, payout_currency: 'US' }).ok).toBe(false);
    expect(
      validateCampaignWrite({ name: 'X', ...host, allowed_regions: ['USA'] }).ok,
    ).toBe(false);
    expect(
      validateCampaignWrite({ name: 'X', ...host, daily_cap: 10, total_cap: 5 }).ok,
    ).toBe(false);
    expect(
      validateCampaignWrite({
        name: 'X',
        ...host,
        starts_at: '2026-12-01T00:00:00.000Z',
        ends_at: '2026-11-01T00:00:00.000Z',
      }).ok,
    ).toBe(false);
  });

  it('requires a company host', () => {
    expect(validateCampaignWrite({ name: 'X' }).ok).toBe(false);
    expect(validateCampaignWrite({ name: 'X', hostname: 'go.brand.com' }).ok).toBe(false);
    const result = validateCampaignWrite({ name: 'X', hostname: '' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe('hostname is required.');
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
