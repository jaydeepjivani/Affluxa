import { describe, expect, it } from 'vitest';
import { leadPayoutLabel, leadPostbackAttempts, leadTimeline, regionLabel, trackingEntries } from './lead-view';

describe('lead view helpers', () => {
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
