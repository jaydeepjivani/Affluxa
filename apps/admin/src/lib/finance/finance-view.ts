import { PAYMENT_STATUSES, canTransitionPaymentStatus, type PaymentStatus } from '@affluxa/shared';

/** Pure helpers for /invoices and /payments (safe for client components). */

export const INVOICE_FILTER_STATUSES = ['awaiting_upload', 'uploaded', 'under_review', 'approved', 'rejected', 'paid'] as const;

export const INVOICE_STATUS_TONE: Record<string, string> = {
  draft: 'tone-draft',
  awaiting_upload: 'tone-paused',
  uploaded: 'tone-draft',
  under_review: 'tone-draft',
  approved: 'tone-active',
  rejected: 'tone-bad',
  paid: 'tone-active',
};

export const PAYMENT_STATUS_TONE: Record<string, string> = {
  pending: 'tone-paused',
  processing: 'tone-draft',
  paid: 'tone-active',
  failed: 'tone-bad',
};

export function statusLabel(status: string | null | undefined): string {
  if (!status) return '—';
  const text = status.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Payment statuses the server will accept next (canTransitionPaymentStatus). */
export function nextPaymentStatuses(from: PaymentStatus | null): PaymentStatus[] {
  return PAYMENT_STATUSES.filter((to) => canTransitionPaymentStatus(from, to).ok);
}

/** Payment can change only on approved invoices (finance-store.updatePayment) and only to a valid next status. */
export function canUpdatePayment(invoiceStatus: string, paymentStatus: PaymentStatus | null): boolean {
  return (invoiceStatus === 'approved' || invoiceStatus === 'paid') && nextPaymentStatuses(paymentStatus).length > 0;
}

/** Review (approve / reject) is possible when an upload is waiting (uploaded → under_review → approved/rejected). */
export function canReview(invoiceStatus: string): boolean {
  return invoiceStatus === 'uploaded' || invoiceStatus === 'under_review';
}

/** Lifecycle steps for the stepper, with the state of each relative to the current status. */
export function invoiceSteps(status: string): Array<{ key: string; label: string; state: 'done' | 'current' | 'todo' | 'bad' }> {
  const order = ['awaiting_upload', 'uploaded', 'under_review', status === 'rejected' ? 'rejected' : 'approved', 'paid'];
  const labels: Record<string, string> = {
    awaiting_upload: 'Awaiting upload',
    uploaded: 'Uploaded',
    under_review: 'Under review',
    approved: 'Approved',
    rejected: 'Rejected',
    paid: 'Paid',
  };
  const current = status === 'draft' ? 0 : order.indexOf(status);
  return order.map((key, index) => ({
    key,
    label: labels[key],
    state: key === 'rejected' ? 'bad' : index < current || (status === 'paid' && key === 'paid') ? 'done' : index === current ? 'current' : 'todo',
  }));
}

/** "Nov 2026" for a YYYY-MM-DD period start. */
export function periodLabel(periodStart: string): string {
  const [year, month] = periodStart.split('-').map(Number);
  if (!year || !month) return periodStart;
  return new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, 15)));
}

/** The current and previous `count - 1` months as { year, month, key: YYYY-MM }. */
export function recentMonths(nowIso: string, count = 4): Array<{ year: number; month: number; key: string; label: string }> {
  const now = new Date(nowIso);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 15));
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    const key = `${year}-${String(month).padStart(2, '0')}`;
    return { year, month, key, label: periodLabel(`${key}-01`) };
  });
}

/** Sum amounts per currency, e.g. "€1,200.00 · $40.00". */
export function sumByCurrency(rows: Array<{ amount: number; currency: string }>, format: (value: number, currency: string) => string): string {
  if (!rows.length) return '—';
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.currency, (totals.get(row.currency) ?? 0) + row.amount);
  return [...totals].map(([currency, value]) => format(value, currency)).join(' · ');
}
