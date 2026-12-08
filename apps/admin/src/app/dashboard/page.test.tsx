import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AdminDashboardSummary, AuditExplorerRecord } from '@affluxa/shared';
import { LeadChartTooltip } from '@/components/dashboard-trend';
import { DashboardScreen } from './page';
import { ReportsScreen } from '../reports/page';
import { AuditLogsScreen } from '../audit-logs/page';
import { listMetricCatalog } from '@/lib/analytics/analytics-service';

const user = { name: 'Ada Lovelace', detail: 'admin' };
const AFF = '11111111-1111-4111-8111-111111111111';
const CMP = '22222222-2222-4222-8222-222222222222';
const now = '2026-11-20T10:00:00.000Z';

const summary = (over: Partial<AdminDashboardSummary> = {}): AdminDashboardSummary => ({
  period: 'daily',
  timezone: 'UTC',
  period_start: '2026-11-20',
  period_end: '2026-11-20',
  currency: 'EUR',
  totals: { sent: 100, accepted: 60, sold: 30, filtered: 20, payout: 900, currency: 'EUR', sell_rate: 0.3 },
  trends: [
    { date: '2026-11-19', sent: 40, accepted: 20, sold: 10, filtered: 4, payout: 300 },
    { date: '2026-11-20', sent: 60, accepted: 40, sold: 20, filtered: 8, payout: 600 },
  ],
  by_affiliate: [{ affiliate_id: AFF, sent: 100, accepted: 60, sold: 30, filtered: 20, payout: 900 }],
  by_campaign: [{ campaign_id: CMP, sent: 100, accepted: 60, sold: 30, payout: 900 }],
  rotator: { total_clicks: 12, total_accepted: 4, total_sold: 2, fallback_clicks: 1, conversion_rate: 0.33 },
  finance: { invoice_count: 3, invoice_amount_sum: 1500, paid_count: 1, paid_amount: 500 },
  whatsapp: { queued: 1, processing: 0, accepted: 5, sent: 5, delivered: 4, failed: 1, dead_letter: 1, log_attempts: 9, reconciles: true },
  reconciles: true,
  ...over,
});

describe('dashboard', () => {
  const screen = (result: Parameters<typeof DashboardScreen>[0]['result'], period = 'daily') =>
    renderToStaticMarkup(createElement(DashboardScreen, { user, brand: 'AFFLUXA', period, result, affiliates: [{ id: AFF, name: 'Northwind Media' }], campaigns: [{ id: CMP, name: 'Solar NL' }] }));

  it('renders totals, funnel, attention, channels and named leaderboards', () => {
    const html = screen({ ok: true, value: summary() });
    expect(html).toContain('€900.00');
    expect(html).toContain('60.0% of sent');
    expect(html).toContain('Sell rate 30.0%');
    expect(html).toContain('Where sent leads ended up');
    expect(html).toContain('Still open');
    expect(html).toContain('2 invoices not marked paid');
    expect(html).toContain('href="/notification-logs?status=dead_letter"');
    expect(html).toContain('Northwind Media');
    expect(html).toContain('Solar NL');
    expect(html).toContain('href="/api/analytics/export?report_type=admin_dashboard&amp;period=daily"');
    expect(html).toContain('href="/dashboard?period=monthly"');
    expect(html).toContain('signed in as Ada Lovelace (admin)');
    expect(html).toContain('Leads over time');
    expect(html).toContain('>Filtered<');
  });

  it('formats sent, accepted, sold and filtered in the chart tooltip', () => {
    const html = renderToStaticMarkup(
      createElement(LeadChartTooltip, {
        point: {
          date: '2026-11-20',
          label: '20 Nov',
          values: { sent: 1200, accepted: 60, sold: 30, filtered: 20, payout: 900 },
          formatted: { sent: '1,200', accepted: '60', sold: '30', filtered: '20', payout: '€900.00' },
        },
      }),
    );
    expect(html).toContain('role="tooltip"');
    expect(html).toContain('20 Nov');
    expect(html).toContain('Leads sent');
    expect(html).toContain('1,200');
    expect(html).toContain('Accepted');
    expect(html).toContain('Sold');
    expect(html).toContain('Filtered');
    expect(html).toContain('20');
  });

  it('keeps reconciliation, empty and error states', () => {
    expect(screen({ ok: true, value: summary({ reconciles: false }) })).toContain('Dashboard breakdowns do not sum to platform totals.');
    const empty = summary({
      totals: { sent: 0, accepted: 0, sold: 0, filtered: 0, payout: 0, currency: 'EUR', sell_rate: null },
      finance: { invoice_count: 0, invoice_amount_sum: 0, paid_count: 0, paid_amount: 0 },
      rotator: { total_clicks: 0, total_accepted: 0, total_sold: 0, fallback_clicks: 0, conversion_rate: null },
      whatsapp: { queued: 0, processing: 0, accepted: 0, sent: 0, delivered: 0, failed: 0, dead_letter: 0, log_attempts: 0, reconciles: true },
    });
    expect(screen({ ok: true, value: empty })).toContain('No activity in this period');
    expect(screen({ ok: false, error: 'analytics down' } as never)).toContain('Unable to load dashboard');
  });
});

describe('reports', () => {
  const catalog = listMetricCatalog().value;
  const tracking = { ok: true as const, value: { timezone: 'UTC', period_start: null, period_end: null, postbacks: { success: 8, failed: 2, skipped: 1, duplicate: 0, success_rate: 0.8 }, rotator: null, reconciles: true } };
  const whatsapp = { ok: true as const, value: summary().whatsapp };
  const finance = { ok: true as const, value: { timezone: 'UTC', currency: 'EUR', invoice_count: 3, invoice_amount_sum: 1500, by_status: { paid: 1, approved: 2 }, paid_count: 1, paid_amount: 500, pending_payment_count: 2, reconciles: true } };
  const screen = (over: Record<string, unknown> = {}, params: Record<string, string> = {}) =>
    renderToStaticMarkup(createElement(ReportsScreen, { user, brand: 'AFFLUXA', params, catalog, tracking, whatsapp, finance, ...over } as never));

  it('renders every report, exports and the catalog', () => {
    const html = screen();
    expect(html).toContain('href="/api/analytics/export?report_type=rotator_tracking"');
    expect(html).toContain('href="/api/analytics/export?report_type=whatsapp"');
    expect(html).toContain('href="/api/analytics/export?report_type=finance"');
    expect(html).toContain('80.0%');
    expect(html).toContain('Log attempts');
    expect(html).toContain('1500.00');
    expect(html).toContain('Failed payments are not included.');
    expect(html).not.toContain('Outstanding');
    expect(html).toContain(`Metric catalog (${catalog.metrics.length} definitions)`);
    expect(html).toContain('Not enabled');
    expect(screen({}, { period: 'weekly' })).toContain('report_type=finance&amp;period=weekly');
    for (const name of ['q', 'from', 'to', 'pageSize', 'breakdown', 'campaign_id', 'affiliate_id', 'destination_id']) expect(html).toContain(`name="${name}"`);
    expect(html).toContain('No visits or leads in this range');
    expect(html).toContain('Visits (clicks)');
    expect(html).toContain('Sell rate (%)');
    expect(html).toContain('No filtered leads in this range');
    expect(html).toContain('does not match the buyer’s requirements');
    expect(html).toContain('ping_response_condition');
    expect(html).toContain('post_response_condition');
    expect(html).toContain('November 2026');
    expect(html).toContain('1 Nov');
    expect(html).toContain('30 Nov');
  });

  it('renders a searchable performance breakdown with destination rows', () => {
    const html = screen(
      {
        performance: {
          ok: true,
          value: {
            timezone: 'UTC',
            currency: 'USD',
            breakdown: 'rotator',
            period_start: null,
            period_end: null,
            range: 'custom',
            totals: { clicks: 4, leads: 2, accepted: 1, filtered: 1, sold: 1, payout: 40, reasons: { region_blocked: 1 } },
            truncated: true,
            groups: [
              {
                key: 'rot-1',
                label: 'Roof rotator',
                metrics: { clicks: 4, leads: 2, accepted: 1, filtered: 1, sold: 1, payout: 40, reasons: { region_blocked: 1 } },
                children: [
                  { key: 'dest-1', label: 'Offer A', metrics: { clicks: 3, leads: 2, accepted: 1, filtered: 1, sold: 1, payout: 40, reasons: { region_blocked: 1 } } },
                ],
              },
            ],
          },
        },
      },
      { tab: 'performance', breakdown: 'rotator', q: 'roof', from: '2026-11-01T00:00', pageSize: '10' },
    );
    expect(html).toContain('Roof rotator');
    expect(html).toContain('Offer A');
    expect(html).toContain('$40.00');
    expect(html).toContain('region_blocked');
    expect(html).toContain('50.0%');
    expect(html).toContain('This range was capped at 50,000 clicks or leads.');
    expect(html).toContain('From / to replaces the period above.');
    expect(html).toContain('name="q"');
    expect(html).toContain('value="roof"');
    expect(html).toContain('Showing 1–1 of 1');
    expect(html).toContain('tab=performance');
    expect(html).toContain('breakdown=rotator');
  });

  it('keeps per-report errors and the empty finance state', () => {
    expect(screen({ tracking: { ok: false, error: 'x' } })).toContain('Tracking report failed');
    expect(screen({ whatsapp: { ok: false, error: 'x' } })).toContain('WhatsApp report failed');
    expect(screen({ finance: { ok: false, error: 'x' } })).toContain('Finance report failed');
    expect(screen({ finance: { ok: true, value: { ...finance.value, invoice_count: 0 } } })).toContain('No invoices yet');
  });
});

describe('audit logs', () => {
  const event: AuditExplorerRecord = {
    id: 'evt-1',
    actor_id: AFF,
    action: 'invoice.payment.update',
    resource_type: 'invoice',
    resource_id: CMP,
    metadata: { to_status: 'paid', token: '[REDACTED]', correlation_id: 'req_1' },
    correlation_id: 'req_1',
    before_summary: 'pending',
    after_summary: 'paid',
    created_at: '2026-11-20T09:00:00.000Z',
  };
  const page = (items: AuditExplorerRecord[]) => ({ ok: true as const, value: { items, page: 1, pageSize: 25, total: items.length, totalPages: 1 } });
  const screen = (params: Record<string, string>, result: Parameters<typeof AuditLogsScreen>[0]['result']) =>
    renderToStaticMarkup(
      createElement(AuditLogsScreen, { user, brand: 'AFFLUXA', now, params, governance: { retention_days: 365, tamper_resistance: 'Append-oriented admin_audit_logs.' }, result, actors: { [AFF]: { name: 'Mira Verbeek', role: 'super_admin' } } }),
    );

  it('renders events with actor names, links, redaction and all filters', () => {
    const html = screen({}, page([event]));
    expect(html).toContain('Retention 365 days.');
    expect(html).toContain('Append-oriented admin_audit_logs.');
    expect(html).toContain('invoice.payment.update');
    expect(html).toContain('Mira Verbeek');
    expect(html).toContain('href="/audit-logs?correlation_id=req_1"');
    // IDs that don't come from metadata.correlation_id aren't linked (the filter can't match them).
    const fromRequestId = screen({}, page([{ ...event, metadata: { request_id: 'req_9' }, correlation_id: 'req_9' }]));
    expect(fromRequestId).toContain('req_9');
    expect(fromRequestId).not.toContain('correlation_id=req_9');
    expect(html).toContain('Status: — → paid');
    expect(html).toContain('[REDACTED]');
    for (const name of ['q', 'action', 'resource_type', 'actor_id', 'correlation_id', 'from', 'to', 'pageSize']) expect(html).toContain(`name="${name}"`);
    expect(html).toContain('href="/audit-logs?action=invoice"');
  });

  it('keeps empty, no-match and error states', () => {
    expect(screen({}, page([]))).toContain('No audit events');
    expect(screen({ action: 'nope' }, page([]))).toContain('No events match these filters');
    expect(screen({ correlation_id: 'req_1' }, page([event]))).toContain('Correlation chain');
    expect(screen({}, { ok: false, error: 'permission denied' } as never)).toContain('Unable to load audit logs');
  });
});
