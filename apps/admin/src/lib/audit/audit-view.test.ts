import { describe, expect, it } from 'vitest';
import { auditQuickRanges, countRedacted, istInputToIso, istParts, resourceLink } from './audit-view';
import { attentionItems, fillTrendDays, leadFunnel } from '../analytics/dashboard-view';

describe('audit view helpers', () => {
  it('links resources and formats times like before', () => {
    expect(resourceLink('invoice', 'abc')).toEqual({ label: 'invoice', href: '/invoices/abc' });
    expect(resourceLink('invoice', null)).toBeNull();
    expect(resourceLink('system_settings', null)).toEqual({ label: 'system settings', href: '/system' });
    expect(resourceLink('unknown', 'x')).toBeNull();
    expect(istParts('2026-11-20T09:00:00.000Z').full).toBe(new Date('2026-11-20T09:00:00.000Z').toLocaleString('en-IN', { timeZone: 'Asia/Calcutta' }));
    expect(countRedacted({ a: '[REDACTED]', b: { c: '[REDACTED]' } })).toBe(2);
    // Quick ranges and the From/To inputs are IST (UTC+05:30); To covers its whole minute.
    expect(auditQuickRanges('2026-11-20T10:00:00.000Z')[0].from).toBe('2026-11-19T15:30');
    expect(istInputToIso('2026-11-20T10:00', 'from')).toBe('2026-11-20T04:30:00.000Z');
    expect(istInputToIso('2026-11-20T10:00', 'to')).toBe('2026-11-20T04:30:59.999Z');
    expect(istInputToIso('2026-11-20', 'from')).toBe('2026-11-20');
    expect(istInputToIso(undefined, 'to')).toBeUndefined();
  });

  it('derives dashboard attention and funnel', () => {
    const base = {
      reconciles: true,
      whatsapp: { failed: 0, dead_letter: 0 },
      finance: { invoice_count: 2, paid_count: 2 },
      rotator: { fallback_clicks: 0 },
    } as never;
    expect(attentionItems(base)).toEqual([]);
    const filled = fillTrendDays([{ date: '2026-11-10', sent: 1, accepted: 0, sold: 0, payout: 0 }, { date: '2026-11-13', sent: 3, accepted: 1, sold: 1, payout: 5 }], 5);
    expect(filled.map((d) => [d.date, d.sent])).toEqual([['2026-11-09', 0], ['2026-11-10', 1], ['2026-11-11', 0], ['2026-11-12', 0], ['2026-11-13', 3]]);
    expect(fillTrendDays([])).toEqual([]);
    expect(leadFunnel({ sent: 10, accepted: 6, sold: 2, filtered: 3, payout: 0, currency: 'EUR', sell_rate: null }).map((p) => p.value)).toEqual([2, 4, 3, 1]);
  });
});
