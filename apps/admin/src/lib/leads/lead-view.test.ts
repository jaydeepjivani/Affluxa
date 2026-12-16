import { describe, expect, it } from 'vitest';
import { leadPayoutLabel, leadPostbackAttempts, leadPrimeGap, leadTimeline, regionLabel, trackingEntries } from './lead-view';

describe('lead view helpers', () => {
  it('names the prime requirements a lead is missing', () => {
    const gap = leadPrimeGap({
      id: '11111111-1111-4111-8111-111111111111',
      external_lead_id: '4002-f070-fbd1-42bd',
      status: 'rejected',
      affiliate_id: null,
      campaign_id: null,
      tracking: { click_id: 'clk_short' },
    });
    expect(gap.missing.map((item) => item.label)).toEqual(['Partner', 'Campaign', 'Matching click']);
    expect(leadPrimeGap({
      id: '11111111-1111-4111-8111-111111111111',
      external_lead_id: 'LEAD-1',
      status: 'accepted',
      affiliate_id: null,
      campaign_id: '22222222-2222-4222-8222-222222222222',
      tracking: {},
    }).missing.map((item) => item.label)).toEqual(['Partner', 'Click']);
    expect(leadPrimeGap({
      id: '11111111-1111-4111-8111-111111111111',
      external_lead_id: 'LEAD-2',
      status: 'sold',
      affiliate_id: '33333333-3333-4333-8333-333333333333',
      campaign_id: '22222222-2222-4222-8222-222222222222',
      tracking: { click_id: 'clk_ok' },
    }).missing).toEqual([]);
  });

  it('formats payout, region and tracking', () => {
    expect(leadPayoutLabel({ payout: null, currency: 'EUR' })).toBe('—');
    expect(leadPayoutLabel({ payout: 12.5, currency: 'EUR' })).toBe('12.5 EUR');
    expect(regionLabel({ region: 'NH', country: 'NL' })).toBe('NH, NL');
    expect(regionLabel({ region: null, country: null })).toBe('—');
    expect(trackingEntries({ click_id: 'c1', subid: 'fb', rotator_id: null })).toEqual([
      { key: 'click_id', label: 'click', value: 'c1' },
      { key: 'subid', label: 'subid', value: 'fb' },
    ]);
  });

  it('merges history newest first', () => {
    const base = { lead_id: 'l', integration_id: 'i', received_at: '' };
    const timeline = leadTimeline({
      status_history: [{ ...base, id: 's1', event_id: 'e1', from_status: null, to_status: 'created', occurred_at: '2026-11-01T10:00:00Z' }],
      payout_history: [{ ...base, id: 'p1', event_id: 'e3', payout: 30, currency: 'EUR', occurred_at: '2026-11-03T10:00:00Z' }],
      filter_logs: [{ ...base, id: 'f1', event_id: 'e2', filter_reason: 'duplicate', metadata: {}, occurred_at: '2026-11-02T10:00:00Z' }],
    });
    expect(timeline.map((entry) => entry.kind)).toEqual(['payout', 'filter', 'status']);
    expect(timeline[0].title).toBe('Payout 30 EUR');
    expect(timeline[0].detail).toBe('payout updated');
    const admin = leadTimeline({
      status_history: [],
      payout_history: [{ ...base, id: 'p2', event_id: 'admin-payout-1', payout: 0.75, currency: 'USD', occurred_at: '2026-11-04T10:00:00Z' }],
      filter_logs: [],
    });
    expect(admin[0].detail).toBe('set by an admin');
  });

  it('shapes fired postbacks with the substituted URL', () => {
    const attempts = leadPostbackAttempts(
      [
        {
          id: 'log-1',
          postback_config_id: 'cfg-1',
          affiliate_id: 'aff',
          event_id: 'evt_1',
          event_type: 'lead.sold',
          lead_status: 'sold',
          external_lead_id: 'CI4-1001',
          attempt: 1,
          idempotency_key: 'k',
          request_url_redacted: 'https://tracker.example/pb?click=c_123&payout=30',
          request_method: 'GET',
          response_status: 200,
          response_body_redacted: 'ok',
          latency_ms: 80,
          outcome: 'success',
          error_message: null,
          created_at: '2026-11-19T09:05:00.000Z',
        },
      ],
      new Map([['cfg-1', 'Northwind · Sold']]),
    );
    expect(attempts).toEqual([
      expect.objectContaining({
        name: 'Northwind · Sold',
        leadStatus: 'sold',
        url: 'https://tracker.example/pb?click=c_123&payout=30',
        httpStatus: 200,
        outcome: 'success',
      }),
    ]);
  });
});
