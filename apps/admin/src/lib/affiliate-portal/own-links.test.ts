import { describe, expect, it } from 'vitest';
import { applyCampaignTrackingHosts, assembleAffiliateOwnLinks, shouldLoadLiveAffiliateLinks } from './own-links';

const AFF = '11111111-1111-4111-8111-111111111111';
const CAMP = '22222222-2222-4222-8222-222222222222';

describe('assembleAffiliateOwnLinks', () => {
  it('fills affiliate and campaign ids and leaves sub-id macros literal', () => {
    const links = assembleAffiliateOwnLinks({
      origin: 'https://admin.example.com/',
      affiliateId: AFF,
      campaigns: [{ id: CAMP, name: 'RH-Roofing-JJ', status: 'active' }],
      rotators: [{ id: '33333333-3333-4333-8333-333333333333', name: 'RH-Roofing-JJ', slug: 'rh-roofing-jj', campaign_id: CAMP }],
    });
    const url = `https://admin.example.com/r/rh-roofing-jj?affiliate_id=${AFF}&campaign_id=${CAMP}&subid1={sub1}&subid2={sub2}&subid3={sub3}`;
    expect(links.rotators[0]?.public_url).toBe(url);
    expect(links.rotators[0]?.public_url).not.toContain('click_id');
    expect(links.campaigns[0]?.tracking_url).toBe(url);
  });

  it('uses the campaign tracking domain instead of the app origin', () => {
    const links = assembleAffiliateOwnLinks({
      origin: 'https://admin.example.com',
      affiliateId: AFF,
      campaigns: [{ id: CAMP, name: 'RH-Roofing-JJ', status: 'active', tracking_host: 'go.brand.com' }],
      rotators: [{ id: '33333333-3333-4333-8333-333333333333', name: 'RH-Roofing-JJ', slug: 'rh-roofing-jj', campaign_id: CAMP }],
    });
    expect(links.campaigns[0]?.tracking_url.startsWith('https://go.brand.com/r/rh-roofing-jj?')).toBe(true);
    expect(links.rotators[0]?.public_url.startsWith('https://go.brand.com/r/rh-roofing-jj?')).toBe(true);
  });

  it('keeps the default origin when the campaign has no tracking domain', () => {
    const rows = applyCampaignTrackingHosts(
      [{ id: CAMP, tracking_host: null }, { id: 'other', tracking_host: 'stale.example' }],
      { [CAMP]: '' },
    );
    expect(rows[0]?.tracking_host).toBeNull();
    expect(rows[1]?.tracking_host).toBe('stale.example');
    const assigned = applyCampaignTrackingHosts(rows, { [CAMP]: 'go.remodelling.homes' });
    expect(assigned[0]?.tracking_host).toBe('go.remodelling.homes');
    expect(assigned[1]?.tracking_host).toBe('stale.example');
  });

  it('lists an assigned campaign with an empty URL when no rotator is attached', () => {
    const links = assembleAffiliateOwnLinks({
      origin: 'https://admin.example.com',
      affiliateId: AFF,
      campaigns: [{ id: CAMP, name: 'RH-Roofing-JJ', status: 'active' }],
      rotators: [],
    });
    expect(links.campaigns).toHaveLength(1);
    expect(links.campaigns[0]?.tracking_url).toBe('');
    expect(links.rotators).toHaveLength(0);
  });

  it('uses 9-digit public codes in the copied link', () => {
    const links = assembleAffiliateOwnLinks({
      origin: 'https://admin.example.com',
      affiliateId: AFF,
      affiliateCode: '482910337',
      campaigns: [{ id: CAMP, name: 'RH-Roofing-JJ', status: 'active', short_code: '109284756' }],
      rotators: [{ id: '33333333-3333-4333-8333-333333333333', name: 'RH-Roofing-JJ', slug: 'rh-roofing-jj', campaign_id: CAMP }],
    });
    const url = 'https://admin.example.com/r/rh-roofing-jj?affiliate_id=482910337&campaign_id=109284756&subid1={sub1}&subid2={sub2}&subid3={sub3}';
    expect(links.rotators[0]?.public_url).toBe(url);
    expect(links.campaigns[0]?.tracking_url).toBe(url);
    expect(links.rotators[0]?.public_url).not.toContain(AFF);
  });

  it('keeps unit tests on the memory store', () => {
    expect(shouldLoadLiveAffiliateLinks({ VITEST: 'true', NEXT_PUBLIC_SUPABASE_URL: 'https://db.example', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon' })).toBe(false);
    expect(
      shouldLoadLiveAffiliateLinks({
        VITEST: 'true',
        AFFLUXA_LIVE_STORE_TESTS: '1',
        NEXT_PUBLIC_SUPABASE_URL: 'https://db.example',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
      }),
    ).toBe(true);
  });
});
