import { describe, expect, it } from 'vitest';
import { validateAffiliateCampaignWrite } from './affiliate-campaigns';

const affiliateId = '11111111-1111-4111-8111-111111111111';
const campaignId = '22222222-2222-4222-8222-222222222222';

describe('affiliate-campaign assignment validation', () => {
  it('accepts a valid assignment', () => {
    const result = validateAffiliateCampaignWrite({
      affiliate_id: affiliateId,
      campaign_id: campaignId,
      status: 'active',
      payout_amount: 12.5,
      payout_currency: 'usd',
      payout_model: 'CPL',
      permissions: { can_edit_postback: true },
      notes: 'VIP',
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.payout_currency).toBe('USD');
  });

  it('rejects reserved permission keys and bad ids', () => {
    expect(
      validateAffiliateCampaignWrite({
        affiliate_id: affiliateId,
        campaign_id: campaignId,
        permissions: { role: 'admin' },
      }).ok,
    ).toBe(false);
    expect(
      validateAffiliateCampaignWrite({
        affiliate_id: 'bad',
        campaign_id: campaignId,
      }).ok,
    ).toBe(false);
  });
});
