import { describe, expect, it } from 'vitest';
import { validateAffiliateCampaignWrite } from '@affluxa/shared';
import { checkPermissionsJson, effectivePayout, overrideLabel } from './assignment-view';

const campaign = { id: 'c', name: 'Solar', status: 'active' as const, payout_amount: 30, payout_currency: 'EUR', payout_model: 'CPA' as const };

describe('assignment view helpers', () => {
  it('falls back to the campaign default field by field', () => {
    expect(effectivePayout({ payout_amount: null, payout_currency: null, payout_model: null }, campaign)).toEqual({
      label: '30.00 EUR · CPA',
      hasOverride: false,
    });
    expect(effectivePayout({ payout_amount: 42.5, payout_currency: null, payout_model: null }, campaign)).toEqual({
      label: '42.50 EUR · CPA',
      hasOverride: true,
    });
    expect(overrideLabel({ payout_amount: null, payout_currency: 'EUR' })).toBe('—');
    expect(overrideLabel({ payout_amount: 12, payout_currency: 'EUR' })).toBe('12 EUR');
  });

  it('flags permissions JSON exactly like the server validator', () => {
    const ids = {
      affiliate_id: '11111111-1111-4111-8111-111111111111',
      campaign_id: '22222222-2222-4222-8222-222222222222',
    };
    for (const raw of ['{}', '', '{"links":true}', '{"role":"x"}', '{"isAdmin":1}', '[]', 'nope', '{"leads_view":1}', '"str"', '   ', ' {} ']) {
      const server = validateAffiliateCampaignWrite({ ...ids, permissions: raw }).ok;
      expect(checkPermissionsJson(raw).ok, raw).toBe(server);
    }
  });
});
