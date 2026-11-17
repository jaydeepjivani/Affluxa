import { describe, expect, it } from 'vitest';
import {
  buildTrackingLink,
  generateClickId,
  trackingLinkAffiliateMatches,
} from './tracking-links';

const AFFILIATE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CAMPAIGN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OTHER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

describe('M03.5 tracking link generation', () => {
  it('preserves attribution and generates click ids', () => {
    const click = generateClickId(() => new Uint8Array(12).fill(1));
    expect(click).toBe('clk_010101010101010101010101');

    const result = buildTrackingLink({
      base_url: 'https://track.example.com/r/offer',
      affiliate_id: AFFILIATE,
      campaign_id: CAMPAIGN,
      sub1: 'facebook',
      extra: { affiliate_id: OTHER, utm_source: 'ads' },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const url = new URL(result.value.url);
    expect(url.searchParams.get('affiliate_id')).toBe(AFFILIATE);
    expect(url.searchParams.get('campaign_id')).toBe(CAMPAIGN);
    expect(url.searchParams.get('sub1')).toBe('facebook');
    expect(url.searchParams.get('utm_source')).toBe('ads');
    expect(trackingLinkAffiliateMatches(result.value.url, AFFILIATE)).toBe(true);
    expect(trackingLinkAffiliateMatches(result.value.url, OTHER)).toBe(false);
  });

  it('rejects invalid base or identity', () => {
    expect(
      buildTrackingLink({
        base_url: 'not-a-url',
        affiliate_id: AFFILIATE,
        campaign_id: CAMPAIGN,
      }).ok,
    ).toBe(false);
    expect(
      buildTrackingLink({
        base_url: 'https://example.com',
        affiliate_id: 'bad',
        campaign_id: CAMPAIGN,
      }).ok,
    ).toBe(false);
  });
});
