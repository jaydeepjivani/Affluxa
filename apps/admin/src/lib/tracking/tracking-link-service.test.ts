import { describe, expect, it } from 'vitest';
import { trackingLinkAffiliateMatches } from '@affluxa/shared';
import { resetLeadRuntimeStoresForTests } from '@/lib/leads/lead-runtime-store';
import { generateTrackingLink, listTrackingLinks } from './tracking-link-service';

const AFFILIATE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CAMPAIGN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OTHER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

describe('M03.5 tracking link service', () => {
  it('locks affiliate identity against tamper extras', async () => {
    resetLeadRuntimeStoresForTests();
    const result = await generateTrackingLink(
      {
        base_url: 'https://go.example.com/offer',
        affiliate_id: AFFILIATE,
        campaign_id: CAMPAIGN,
        sub1: 'fb',
        extra: { affiliate_id: OTHER },
      },
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(trackingLinkAffiliateMatches(result.value.generated_url, AFFILIATE)).toBe(
      true,
    );
    const listed = await listTrackingLinks({ affiliate_id: AFFILIATE });
    expect(listed.ok && listed.value.length).toBe(1);
  });
});
