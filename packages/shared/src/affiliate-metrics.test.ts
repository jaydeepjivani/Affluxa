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

    expect(result.sent).toBe(3);
    expect(result.accepted).toBe(2);
    expect(result.sold).toBe(1);
    expect(result.filtered).toBe(1);
    expect(result.payout).toBe(25);
    expect(result.sell_rate).toBe(0.5);
    expect(result.by_sub_source[0]?.key).toBe('fb');

    const check = assertAggregateOnly(result as unknown as Record<string, unknown>);
    expect(check.ok).toBe(true);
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

  it('rejects payloads with lead detail keys', () => {
    expect(assertAggregateOnly({ sent: 1, fields: {} }).ok).toBe(false);
    expect(assertAggregateOnly({ sent: 1, leads: [] }).ok).toBe(false);
  });
});
