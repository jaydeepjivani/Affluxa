import { describe, expect, it } from 'vitest';
import { auditQuickRanges, countRedacted, istParts, resourceLink } from './audit-view';
import { attentionItems, leadFunnel } from '../analytics/dashboard-view';

describe('audit view helpers', () => {
  it('links resources and formats times like before', () => {
    expect(resourceLink('invoice', 'abc')).toEqual({ label: 'invoice', href: '/invoices/abc' });
    expect(resourceLink('invoice', null)).toBeNull();
    expect(resourceLink('system_settings', null)).toEqual({ label: 'system settings', href: '/system' });
    expect(resourceLink('unknown', 'x')).toBeNull();
    expect(istParts('2026-11-20T09:00:00.000Z').full).toBe(new Date('2026-11-20T09:00:00.000Z').toLocaleString('en-IN', { timeZone: 'Asia/Calcutta' }));
    expect(countRedacted({ a: '[REDACTED]', b: { c: '[REDACTED]' } })).toBe(2);
    expect(auditQuickRanges('2026-11-20T10:00:00.000Z')[0].from).toBe('2026-11-19T10:00');
  });

  it('derives dashboard attention and funnel', () => {
    const base = {
      reconciles: true,
      whatsapp: { failed: 0, dead_letter: 0 },
      finance: { invoice_count: 2, paid_count: 2 },
      rotator: { fallback_clicks: 0 },
    } as never;
    expect(attentionItems(base)).toEqual([]);
    expect(leadFunnel({ sent: 10, accepted: 6, sold: 2, filtered: 3, payout: 0, currency: 'EUR', sell_rate: null }).map((p) => p.value)).toEqual([2, 4, 3, 1]);
  });
});
