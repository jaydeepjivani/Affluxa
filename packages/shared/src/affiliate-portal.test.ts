import { describe, expect, it } from 'vitest';
import {
  AFFILIATE_PORTAL_NAV,
  assertNoLeadRoutes,
  buildAffiliateCampaignLink,
  buildAffiliateRotatorLink,
  rejectLeadDetailPayload,
} from './affiliate-portal';

const AFFILIATE = '11111111-1111-4111-8111-111111111111';
const CAMPAIGN = '33333333-3333-4333-8333-333333333333';

describe('affiliate portal helpers', () => {
  it('has no leads navigation', () => {
    expect(assertNoLeadRoutes(AFFILIATE_PORTAL_NAV)).toBe(true);
  });

  it('locks affiliate identity on campaign links', () => {
    const result = buildAffiliateCampaignLink({
      base_url: 'https://track.example.com/c',
      session_affiliate_id: AFFILIATE,
      campaign_id: CAMPAIGN,
      campaign_name: 'Demo',
      campaign_status: 'active',
      extra: {
        affiliate_id: '99999999-9999-4999-8999-999999999999',
        campaign_id: '88888888-8888-4888-8888-888888888888',
      },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.tracking_url).toContain(`affiliate_id=${AFFILIATE}`);
    expect(result.value.tracking_url).toContain(`campaign_id=${CAMPAIGN}`);
    expect(result.value.tracking_url).not.toContain('99999999');
  });

  it('builds public rotator links without admin config fields', () => {
    const result = buildAffiliateRotatorLink({
      public_base_url: 'https://go.example.com',
      session_affiliate_id: AFFILIATE,
      rotator_id: '44444444-4444-4444-8444-444444444444',
      rotator_name: 'Main',
      rotator_slug: 'main-offer',
      campaign_id: CAMPAIGN,
      campaign_name: 'Demo',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.public_url).toBe(
      `https://go.example.com/r/main-offer?affiliate_id=${AFFILIATE}&campaign_id=${CAMPAIGN}&subid1={sub1}&subid2={sub2}&subid3={sub3}`,
    );
    expect(result.value.public_url).not.toContain('click_id');
    expect(result.value).not.toHaveProperty('weight');
    expect(result.value).not.toHaveProperty('daily_cap');
    expect(result.value).not.toHaveProperty('destinations');
  });

  it('puts 9-digit codes in the partner rotator link', () => {
    const result = buildAffiliateRotatorLink({
      public_base_url: 'https://go.example.com',
      session_affiliate_id: AFFILIATE,
      rotator_id: '44444444-4444-4444-8444-444444444444',
      rotator_name: 'Main',
      rotator_slug: 'main-offer',
      campaign_id: CAMPAIGN,
      campaign_name: 'Demo',
      affiliate_code: '482910337',
      campaign_code: '109284756',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.public_url).toBe(
      'https://go.example.com/r/main-offer?affiliate_id=482910337&campaign_id=109284756&subid1={sub1}&subid2={sub2}&subid3={sub3}',
    );
    expect(result.value).not.toHaveProperty('weight');
    expect(result.value).not.toHaveProperty('daily_cap');
    expect(result.value).not.toHaveProperty('destinations');
  });

  it('rejects lead-detail shaped payloads', () => {
    expect(rejectLeadDetailPayload({ fields: { phone: '1' } }).ok).toBe(false);
    expect(rejectLeadDetailPayload({ sent: 1 }).ok).toBe(true);
  });
});
