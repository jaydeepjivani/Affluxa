import type { AdminDashboardSummary } from '@affluxa/shared';

/** Pure helpers for the /dashboard screen. */

export type AttentionItem = { title: string; detail: string; href: string; cta: string; tone: 'bad' | 'warn' };

/** Things an admin should look at, derived from the dashboard summary only. */
export function attentionItems(summary: AdminDashboardSummary): AttentionItem[] {
  const items: AttentionItem[] = [];
  const wa = summary.whatsapp;
  if (!summary.reconciles) {
    items.push({ title: 'Totals don’t reconcile', detail: 'Breakdowns don’t sum to platform totals.', href: '/audit-logs', cta: 'Audit log', tone: 'bad' });
  }
  if (wa.dead_letter > 0) {
    items.push({ title: `${wa.dead_letter} WhatsApp dead letter${wa.dead_letter === 1 ? '' : 's'}`, detail: 'Messages that gave up after the last retry.', href: '/notification-logs?status=dead_letter', cta: 'Logs', tone: 'bad' });
  }
  if (wa.failed > 0) {
    items.push({ title: `${wa.failed} WhatsApp send${wa.failed === 1 ? '' : 's'} failed`, detail: 'Retried with backoff; check the provider error.', href: '/notification-logs?status=failed', cta: 'Logs', tone: 'warn' });
  }
  const unpaid = summary.finance.invoice_count - summary.finance.paid_count;
  if (unpaid > 0) {
    items.push({
      title: `${unpaid} invoice${unpaid === 1 ? '' : 's'} not marked paid`,
      detail: 'Includes invoices awaiting upload, review or payment, and rejected ones.',
      href: '/invoices',
      cta: 'Invoices',
      tone: 'warn',
    });
  }
  if (summary.rotator.fallback_clicks > 0) {
    items.push({ title: `${summary.rotator.fallback_clicks} fallback click${summary.rotator.fallback_clicks === 1 ? '' : 's'} today`, detail: 'Regular rotator destinations were capped or paused.', href: '/rotators', cta: 'Rotators', tone: 'warn' });
  }
  return items;
}

/** Where sent leads ended up: sold, accepted but not sold, filtered, still open. */
export function leadFunnel(totals: AdminDashboardSummary['totals']): Array<{ key: string; label: string; value: number; share: number }> {
  const sold = totals.sold;
  const accepted = Math.max(0, totals.accepted - totals.sold);
  const filtered = totals.filtered;
  const open = Math.max(0, totals.sent - totals.accepted - totals.filtered);
  const parts = [
    { key: 'sold', label: 'Sold', value: sold },
    { key: 'accepted', label: 'Accepted, not sold', value: accepted },
    { key: 'filtered', label: 'Filtered', value: filtered },
    { key: 'open', label: 'Still open', value: open },
  ];
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  return parts.map((p) => ({ ...p, share: total ? p.value / total : 0 }));
}

/** Daily points for the last `days` days ending at the latest trend date, with missing days as zeros. */
export function fillTrendDays<T extends { date: string; sent: number; accepted: number; sold: number; payout: number; filtered?: number }>(trends: T[], days = 14) {
  if (!trends.length) return [];
  const byDate = new Map(trends.map((t) => [t.date, t]));
  const last = [...trends].map((t) => t.date).sort().pop() as string;
  const end = Date.parse(`${last}T00:00:00Z`);
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(end - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    const point = byDate.get(date);
    return {
      date,
      sent: point?.sent ?? 0,
      accepted: point?.accepted ?? 0,
      sold: point?.sold ?? 0,
      filtered: point?.filtered ?? 0,
      payout: point?.payout ?? 0,
    };
  });
}
