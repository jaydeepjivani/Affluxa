import { describe, expect, it } from 'vitest';
import {
  aggregateAffiliateMetrics,
  assertAggregateOnly,
  computeSellRate,
  periodBounds,
} from './affiliate-metrics';
import type { AffiliateMetricLeadInput } from './affiliate-metrics';

const AFFILIATE = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

function lead(
  overrides: Partial<AffiliateMetricLeadInput> & { status: AffiliateMetricLeadInput['status'] },
): AffiliateMetricLeadInput {
  return {
    affiliate_id: AFFILIATE,
    campaign_id: '33333333-3333-4333-8333-333333333333',
    payout: 10,
    currency: 'USD',
    tracking: { landing_page_id: 'lp-1', subid: 'fb' },
    source_occurred_at: '2026-11-17T10:00:00.000Z',
    accepted_at: null,
    sold_at: null,
    created_at: '2026-11-17T10:00:00.000Z',
    ...overrides,
  };
}

describe('affiliate metrics', () => {
  it('computes zero-safe sell rate', () => {
    expect(computeSellRate(0, 0)).toBeNull();
    expect(computeSellRate(2, 4)).toBe(0.5);
  });

  it('aggregates only the session affiliate and omits lead detail keys', () => {
    const now = new Date('2026-11-17T12:00:00.000Z');
    const result = aggregateAffiliateMetrics({
      affiliate_id: AFFILIATE,
      period: 'all_time',
      timezone: 'UTC',
      leads: [
        lead({ status: 'accepted' }),
        lead({ status: 'sold', payout: 25 }),
        lead({ status: 'filtered' }),
        lead({ status: 'sold', affiliate_id: OTHER, payout: 99 }),
      ],
      now,
    });

    expect(result.clicks).toBe(0);
    expect(result.sent).toBe(3);
    expect(result.accepted).toBe(2);
    expect(result.sold).toBe(1);
    expect(result.filtered).toBe(1);
    expect(result.payout).toBe(25);
    expect(result.sell_rate).toBe(0.5);
    expect(result.by_sub_source[0]?.key).toBe('direct');
    expect(result.by_landing_page[0]?.key).toBe('unknown');

    const check = assertAggregateOnly(result as unknown as Record<string, unknown>);
    expect(check.ok).toBe(true);
  });

  it('groups by landing url and the selected subid', () => {
    const page = '11111111-1111-4111-8111-111111111111';
    const result = aggregateAffiliateMetrics({
      affiliate_id: AFFILIATE,
      period: 'all_time',
      timezone: 'UTC',
      subidField: 'subid1',
      landingPageUrls: { [page]: 'https://pages.example/offer?x=1' },
      leads: [
        lead({
          status: 'sold',
          tracking: { landing_page_id: page, subid: 'legacy', subid1: 'alpha', subid2: 'beta' },
          fields: { lp_url: 'https://offer.example/lp?click=1', phone: '555' },
        }),
        lead({
          status: 'accepted',
          payout: 0,
          tracking: { subid1: 'alpha', subid2: 'other' },
          fields: { lp_url: 'https://offer.example/lp?other=1#form' },
        }),
        lead({
          status: 'sold',
          tracking: { landing_page_id: page, subid2: 'beta' },
          fields: {},
        }),
        lead({
          status: 'sold',
          affiliate_id: OTHER,
          tracking: { subid1: 'nope' },
          fields: { lp_url: 'https://other.example/secret' },
        }),
      ],
    });

    expect(result.by_landing_page.map((row) => row.key)).toEqual([
      'https://offer.example/lp',
      'https://pages.example/offer',
    ]);
    expect(result.by_landing_page[0]?.sent).toBe(2);
    expect(result.by_sub_source.map((row) => [row.key, row.sent])).toEqual([
      ['alpha', 2],
      ['direct', 1],
    ]);
    expect(JSON.stringify(result)).not.toContain('555');
    expect(JSON.stringify(result)).not.toContain('other.example');
    expect(JSON.stringify(result)).not.toContain('legacy');
  });

  it('uses timezone-aware daily bounds', () => {
    const bounds = periodBounds(
      'daily',
      'Asia/Kolkata',
      new Date('2026-11-17T12:00:00.000Z'),
    );
    expect(bounds.start).toBeTruthy();
    expect(bounds.end).toBeTruthy();
    expect(Date.parse(bounds.end!) - Date.parse(bounds.start!)).toBe(
      24 * 60 * 60 * 1000,
    );
  });

  it('counts clicks for this affiliate only, including a period with no leads', () => {
    const now = new Date('2026-11-17T12:00:00.000Z');
    const campaign = '33333333-3333-4333-8333-333333333333';
    const page = '44444444-4444-4444-8444-444444444444';
    const result = aggregateAffiliateMetrics({
      affiliate_id: AFFILIATE,
      period: 'daily',
      timezone: 'UTC',
      subidField: 'subid1',
      landingPageUrls: { [page]: 'https://pages.example/offer?x=1' },
      leads: [],
      clicks: [
        {
          affiliate_id: AFFILIATE,
          campaign_id: campaign,
          landing_page_id: page,
          subid1: 'alpha',
          created_at: '2026-11-17T09:00:00.000Z',
        },
        {
          affiliate_id: AFFILIATE,
          campaign_id: campaign,
          landing_page_id: page,
          subid1: 'alpha',
          created_at: '2026-11-17T11:00:00.000Z',
        },
        {
          affiliate_id: OTHER,
          campaign_id: campaign,
          landing_page_id: page,
          subid1: 'alpha',
          created_at: '2026-11-17T11:00:00.000Z',
        },
        {
          affiliate_id: AFFILIATE,
          campaign_id: campaign,
          landing_page_id: null,
          subid1: 'yesterday',
          created_at: '2026-11-16T11:00:00.000Z',
        },
      ],
      now,
    });

    expect(result.clicks).toBe(2);
    expect(result.sent).toBe(0);
    expect(result.by_campaign).toEqual([
      expect.objectContaining({ key: campaign, clicks: 2, sent: 0 }),
    ]);
    expect(result.by_landing_page[0]).toEqual(expect.objectContaining({ key: 'https://pages.example/offer', clicks: 2 }));
    expect(result.by_sub_source[0]).toEqual(expect.objectContaining({ key: 'alpha', clicks: 2 }));
    expect(JSON.stringify(result)).not.toContain('yesterday');
    expect(JSON.stringify(result)).not.toContain(OTHER);
  });

  it('rejects payloads with lead detail keys', () => {
    expect(assertAggregateOnly({ sent: 1, fields: {} }).ok).toBe(false);
    expect(assertAggregateOnly({ sent: 1, leads: [] }).ok).toBe(false);
  });
});
