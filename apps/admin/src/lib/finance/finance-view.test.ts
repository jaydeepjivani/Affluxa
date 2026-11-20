import { describe, expect, it } from 'vitest';
import { canReview, canUpdatePayment, invoiceSteps, nextPaymentStatuses, periodLabel, recentMonths, sumByCurrency } from './finance-view';
import { deliveredRate, explainReason, quickRanges } from '../whatsapp/notification-log-view';

describe('finance view helpers', () => {
  it('offers only valid payment transitions', () => {
    expect(nextPaymentStatuses(null)).toEqual(['pending', 'processing']);
    expect(nextPaymentStatuses('pending')).toEqual(['processing', 'paid', 'failed']);
    expect(nextPaymentStatuses('paid')).toEqual([]);
    expect(canUpdatePayment('approved', 'pending')).toBe(true);
    expect(canUpdatePayment('uploaded', null)).toBe(false);
    expect(canUpdatePayment('paid', 'paid')).toBe(false);
    expect(canReview('under_review')).toBe(true);
    expect(canReview('approved')).toBe(false);
  });

  it('builds lifecycle steps, periods and totals', () => {
    expect(invoiceSteps('under_review').map((s) => s.state)).toEqual(['done', 'done', 'current', 'todo', 'todo']);
    expect(invoiceSteps('rejected').find((s) => s.key === 'rejected')?.state).toBe('bad');
    expect(invoiceSteps('paid').every((s) => s.state === 'done')).toBe(true);
    expect(periodLabel('2026-10-01')).toBe('Oct 2026');
    expect(recentMonths('2026-01-15T00:00:00Z', 2).map((m) => m.key)).toEqual(['2026-01', '2025-12']);
    expect(sumByCurrency([{ amount: 1, currency: 'EUR' }, { amount: 2, currency: 'EUR' }, { amount: 5, currency: 'USD' }], (v, c) => `${v} ${c}`)).toBe('3 EUR · 5 USD');
  });

  it('explains notification outcomes', () => {
    expect(explainReason('admin_suspended')).toContain('admin suspension');
    expect(explainReason('timeout')).toBeNull();
    expect(deliveredRate(['delivered', 'failed', 'skipped'])).toBe(0.5);
    expect(deliveredRate(['skipped'])).toBeNull();
    expect(quickRanges('2026-11-20T10:00:00.000Z')[0]).toEqual({ label: '24h', from: '2026-11-19T10:00' });
  });
});
