import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref } from '@affluxa/ui';
import { isAdminRole } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { getFinanceAnalyticsReport, getPerformanceReport, getTrackingAnalyticsReport, getWhatsAppAnalyticsReport, listMetricCatalog } from '@/lib/analytics/analytics-service';
import { emptyMetrics, emptyMonthPerformance } from '@/lib/analytics/performance-report';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { formatCount, formatMoney, formatRate } from '@/lib/format';
import { statusLabel } from '@/lib/finance/finance-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { PerformancePanel } from '@/components/performance-report-panel';
import { MetricCatalog, ReportTabs } from '@/components/report-tabs';
import ui from '../clear-ui.module.css';
import styles from './reports.module.css';

type Params = {
  period?: string;
  tab?: string;
  breakdown?: string;
  sub?: string;
  q?: string;
  from?: string;
  to?: string;
  page?: string;
  pageSize?: string;
  campaign_id?: string;
  affiliate_id?: string;
  destination_id?: string;
  company?: string;
};
type SearchParams = Promise<Params>;
type Catalog = ReturnType<typeof listMetricCatalog>['value'];
type Tracking = Awaited<ReturnType<typeof getTrackingAnalyticsReport>>;
type WhatsApp = Awaited<ReturnType<typeof getWhatsAppAnalyticsReport>>;
type Finance = Awaited<ReturnType<typeof getFinanceAnalyticsReport>>;
type Performance = Awaited<ReturnType<typeof getPerformanceReport>>;

const EMPTY_PERFORMANCE: Performance = {
  ok: true,
  value: {
    timezone: 'UTC',
    currency: 'USD',
    breakdown: 'campaign',
    period_start: null,
    period_end: null,
    range: 'period',
    totals: emptyMetrics(),
    groups: [],
    truncated: false,
    filters: { campaigns: [], affiliates: [], rotators: [], companies: [] },
    month: emptyMonthPerformance(new Date('2026-11-20T10:00:00.000Z'), 'UTC'),
  },
};

const PERIODS = [
  { value: 'daily', label: 'Today' },
  { value: 'weekly', label: 'This week' },
  { value: 'monthly', label: 'This month' },
  { value: 'all_time', label: 'All time' },
] as const;

const WA_PARTS = [
  { key: 'delivered', label: 'Delivered', detail: 'Confirmed by the provider', color: 'var(--p-ok)' },
  { key: 'sent', label: 'Sent', detail: 'Sent by the provider, delivery not confirmed', color: 'color-mix(in oklch, var(--p-ok) 45%, var(--p-card))' },
  { key: 'accepted', label: 'Accepted', detail: 'Provider accepted, not yet sent', color: 'var(--p-acc)' },
  { key: 'processing', label: 'Processing', detail: 'Picked up by the worker', color: 'color-mix(in oklch, var(--p-acc) 40%, var(--p-card))' },
  { key: 'queued', label: 'Queued', detail: 'Waiting for the worker', color: 'var(--p-line-strong)' },
  { key: 'failed', label: 'Failed', detail: 'Retried with backoff', color: 'var(--p-warn)' },
  { key: 'dead_letter', label: 'Dead letter', detail: 'Gave up after max attempts', color: 'var(--p-bad)' },
] as const;

export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  let profile;
  try {
    profile = await requirePermission('reports.read');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const showCompany = isAdminRole(profile.role);
  // Optional period (additive): without it the services use their default, as before.
  const period = params.period;
  const nowIso = new Date().toISOString();
  const catalog = listMetricCatalog();
  const [tracking, whatsapp, finance, locale, performance] = await Promise.all([
    getTrackingAnalyticsReport(period ? { period } : {}),
    getWhatsAppAnalyticsReport(period ? { period } : undefined),
    getFinanceAnalyticsReport(period ? { period } : undefined),
    loadAdminLocale(),
    getPerformanceReport({
      period,
      from: params.from,
      to: params.to,
      breakdown: params.breakdown,
      subid: params.sub,
      campaignId: params.campaign_id,
      affiliateId: params.affiliate_id,
      destinationId: params.destination_id,
      company: showCompany ? params.company : undefined,
      includeCompanies: showCompany,
      now: nowIso,
    }),
  ]);

  return (
    <ReportsScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      now={nowIso}
      params={params}
      catalog={catalog.value}
      tracking={tracking}
      whatsapp={whatsapp}
      finance={finance}
      performance={performance}
      showCompany={showCompany}
    />
  );
}

export function ReportsScreen({
  user,
  brand,
  timezone = 'UTC',
  now = '2026-11-20T10:00:00.000Z',
  params,
  catalog,
  tracking,
  whatsapp,
  finance,
  performance = EMPTY_PERFORMANCE,
  showCompany = false,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone?: string;
  now?: string;
  params: Params;
  catalog: Catalog;
  tracking: Tracking;
  whatsapp: WhatsApp;
  finance: Finance;
  performance?: Performance;
  showCompany?: boolean;
}) {
  const active = PERIODS.find((p) => p.value === params.period)?.value ?? 'daily';
  const periodLabel = PERIODS.find((p) => p.value === active)?.label ?? 'Today';
  const exportHref = (type: string) => `/api/analytics/export?report_type=${type}${params.period ? `&period=${encodeURIComponent(params.period)}` : ''}`;
  const periodHref = (period: string) =>
    buildTableHref('/reports', { tab: params.tab, breakdown: params.breakdown, sub: params.sub, q: params.q, from: params.from, to: params.to, pageSize: params.pageSize, campaign_id: params.campaign_id, affiliate_id: params.affiliate_id, destination_id: params.destination_id, company: showCompany ? params.company : undefined }, { period });

  const trackingPanel = !tracking.ok ? (
    <div className={ui.errorBox} role="alert">
      <b>Tracking report failed</b>
      <p>{tracking.error}</p>
    </div>
  ) : (
    <>
      <div className={ui.kpis}>
        <div className={ui.kpi}>
          <span>Postback success</span>
          <b>{formatCount(tracking.value.postbacks.success)}</b>
          <small>{periodLabel}</small>
        </div>
        <div className={ui.kpi}>
          <span>Postback failed</span>
          <b>{formatCount(tracking.value.postbacks.failed)}</b>
          <small>
            {formatCount(tracking.value.postbacks.skipped)} skipped · {formatCount(tracking.value.postbacks.duplicate)} duplicate
          </small>
        </div>
        <div className={ui.kpi}>
          <span>Success rate</span>
          <b>{tracking.value.postbacks.success_rate == null ? '—' : `${(tracking.value.postbacks.success_rate * 100).toFixed(1)}%`}</b>
          <small>Success / (success + failed)</small>
        </div>
        <div className={ui.kpi}>
          <span>Rotator clicks</span>
          <b>{formatCount(tracking.value.rotator?.total_clicks ?? 0)}</b>
          <small>{formatCount(tracking.value.rotator?.total_accepted ?? 0)} accepted · today</small>
        </div>
      </div>
      <section className={ui.card} aria-labelledby="rep-track">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="rep-track">
            Postback / rotator tracking
          </h2>
          <span className={ui.pushRight}>
            <Link href="/postbacks/logs" className={ui.cardLink}>
              Postback logs →
            </Link>{' '}
            <Link href="/rotators" className={ui.cardLink}>
              Rotators →
            </Link>
          </span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className={ui.table} style={{ minWidth: 560 }}>
            <caption className="afx-visually-hidden">Postback / rotator tracking</caption>
            <thead>
              <tr>
                <th scope="col">Postback success</th>
                <th scope="col">Postback failed</th>
                <th scope="col">Success rate</th>
                <th scope="col">Rotator clicks</th>
                <th scope="col">Rotator accepted</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{tracking.value.postbacks.success}</td>
                <td>{tracking.value.postbacks.failed}</td>
                <td>{tracking.value.postbacks.success_rate == null ? '—' : `${(tracking.value.postbacks.success_rate * 100).toFixed(1)}%`}</td>
                <td>{tracking.value.rotator?.total_clicks ?? 0}</td>
                <td>{tracking.value.rotator?.total_accepted ?? 0}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className={ui.note}>{catalog.rotator_scope_note}</p>
        {tracking.value.domains?.length ? (
          <div style={{ overflowX: 'auto', marginTop: 16 }}>
            <table className={ui.table} style={{ minWidth: 560 }}>
              <caption className="afx-visually-hidden">Clicks by tracking domain</caption>
              <thead>
                <tr>
                  <th scope="col">Tracking domain</th>
                  <th scope="col">Clicks</th>
                  <th scope="col">Partners</th>
                  <th scope="col">Campaigns</th>
                </tr>
              </thead>
              <tbody>
                {tracking.value.domains?.map((row) => (
                  <tr key={row.tracking_domain_id}>
                    <td>{row.hostname}</td>
                    <td>{formatCount(row.clicks)}</td>
                    <td>{formatCount(row.affiliates)}</td>
                    <td>{formatCount(row.campaigns)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </>
  );

  const waTotal = whatsapp.ok ? WA_PARTS.reduce((sum, part) => sum + whatsapp.value[part.key], 0) : 0;
  const whatsappPanel = !whatsapp.ok ? (
    <div className={ui.errorBox} role="alert">
      <b>WhatsApp report failed</b>
      <p>{whatsapp.error}</p>
    </div>
  ) : (
    <>
      <div className={ui.kpis}>
        <div className={ui.kpi}>
          <span>Delivered</span>
          <b>{formatCount(whatsapp.value.delivered)}</b>
          <small>{formatRate(waTotal ? whatsapp.value.delivered / waTotal : null)} of messages</small>
        </div>
        <div className={ui.kpi}>
          <span>Accepted</span>
          <b>{formatCount(whatsapp.value.accepted)}</b>
          <small>API accepted ≠ delivered</small>
        </div>
        <div className={ui.kpi}>
          <span>Failed · dead letter</span>
          <b>
            {formatCount(whatsapp.value.failed)} · {formatCount(whatsapp.value.dead_letter)}
          </b>
          <small>Need attention</small>
        </div>
        <div className={ui.kpi}>
          <span>Log attempts</span>
          <b>{formatCount(whatsapp.value.log_attempts)}</b>
          <small>Every send try, incl. retries</small>
        </div>
      </div>
      <section className={ui.card} aria-labelledby="rep-wa">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="rep-wa">
            WhatsApp notification outcomes
          </h2>
          <Link href="/notification-logs" className={`${ui.cardLink} ${ui.pushRight}`}>
            Notification logs →
          </Link>
        </div>
        <div className={styles.split} role="img" aria-label={WA_PARTS.map((p) => `${p.label} ${whatsapp.value[p.key]}`).join(', ')}>
          {waTotal
            ? WA_PARTS.map((part) =>
                whatsapp.value[part.key] ? <span key={part.key} style={{ width: `${(whatsapp.value[part.key] / waTotal) * 100}%`, background: part.color }} /> : null,
              )
            : null}
        </div>
        <ul className={styles.splitRows}>
          {WA_PARTS.map((part) => (
            <li key={part.key}>
              <span className={styles.swatch} style={{ background: part.color }} aria-hidden="true" />
              <span>
                <b>{part.label}</b> <span className={ui.sub}>{part.detail}</span>
              </span>
              <b>{formatCount(whatsapp.value[part.key])}</b>
              <span className={ui.sub}>{formatRate(waTotal ? whatsapp.value[part.key] / waTotal : null)}</span>
            </li>
          ))}
        </ul>
        <p className={ui.note}>API accepted ≠ delivered. Log attempts ({formatCount(whatsapp.value.log_attempts)}) count every send try, including retries.</p>
      </section>
    </>
  );

  const financePanel = !finance.ok ? (
    <div className={ui.errorBox} role="alert">
      <b>Finance report failed</b>
      <p>{finance.error}</p>
    </div>
  ) : finance.value.invoice_count === 0 ? (
    <section className={ui.card}>
      <div className={ui.empty}>
        <b>No invoices yet</b>
        <p>Finance report totals appear after invoice generation.</p>
        <Link href="/invoices" className={ui.btn}>
          Go to invoices
        </Link>
      </div>
    </section>
  ) : (
    <>
      <div className={ui.kpis}>
        <div className={ui.kpi}>
          <span>Invoices</span>
          <b>{formatCount(finance.value.invoice_count)}</b>
          <small>{formatMoney(finance.value.invoice_amount_sum, finance.value.currency)} invoiced</small>
        </div>
        <div className={ui.kpi}>
          <span>Paid</span>
          <b>{formatCount(finance.value.paid_count)}</b>
          <small>{formatMoney(finance.value.paid_amount, finance.value.currency)}</small>
        </div>
        <div className={ui.kpi}>
          <span>Pending payment</span>
          <b>{formatCount(finance.value.pending_payment_count)}</b>
          <small>Payment pending or processing</small>
        </div>
        <div className={ui.kpi}>
          <span>Rejected</span>
          <b>{formatCount(finance.value.by_status.rejected ?? 0)}</b>
          <small>Waiting for a corrected upload</small>
        </div>
      </div>
      <section className={ui.card} aria-labelledby="rep-fin">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="rep-fin">
            Finance summary ({finance.value.currency})
          </h2>
          <Link href="/invoices" className={`${ui.cardLink} ${ui.pushRight}`}>
            Invoices →
          </Link>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className={ui.table} style={{ minWidth: 520 }}>
            <caption className="afx-visually-hidden">Finance summary</caption>
            <thead>
              <tr>
                <th scope="col">Invoices</th>
                <th scope="col">Amount sum</th>
                <th scope="col">Paid count</th>
                <th scope="col">Paid amount</th>
                <th scope="col">Pending payment</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{finance.value.invoice_count}</td>
                <td>{finance.value.invoice_amount_sum.toFixed(2)}</td>
                <td>{finance.value.paid_count}</td>
                <td>{finance.value.paid_amount.toFixed(2)}</td>
                <td>{finance.value.pending_payment_count}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {Object.keys(finance.value.by_status).length ? (
          <div className={styles.sourceChips} aria-label="Invoices by status">
            {Object.entries(finance.value.by_status).map(([status, count]) => (
              <Link key={status} href={`/invoices?invoice_status=${encodeURIComponent(status)}`} className={ui.chip}>
                {statusLabel(status)} · {count}
              </Link>
            ))}
          </div>
        ) : null}
      </section>
      <div className={styles.notes}>
        <p>
          <b>Currency.</b> {catalog.currency_note}
        </p>
        <p>
          <b>Pending payment</b> counts invoices whose payment is pending or processing, plus approved invoices with no payment recorded yet. Failed payments are not included.
        </p>
      </div>
    </>
  );

  return (
    <ClearAdminShell brand={brand} activeHref="/reports" user={user} crumbs={[{ label: 'Overview' }, { label: 'Reports' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Reports</h1>
            <p className={ui.lede}>Campaign, affiliate and rotator performance, plus tracking, WhatsApp and finance summaries. Scheduled reports are not enabled.</p>
          </div>
          <div className={ui.headerActions}>
            <nav aria-label="Period" className={styles.periods}>
              {PERIODS.map((p) => (
                <a key={p.value} href={periodHref(p.value)} aria-current={p.value === active ? 'page' : undefined}>
                  {p.label}
                </a>
              ))}
            </nav>
          </div>
        </header>

        <section className={ui.card} aria-labelledby="rep-exports">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="rep-exports">
              CSV exports
            </h2>
            <span className={ui.cardNote}>Aggregates only — no lead rows or customer PII</span>
          </div>
          <div className={styles.exports}>
            <a className={styles.export} href={exportHref('rotator_tracking')}>
              <b>Export tracking CSV</b>
              <code>report_type=rotator_tracking</code>
            </a>
            <a className={styles.export} href={exportHref('whatsapp')}>
              <b>Export WhatsApp CSV</b>
              <code>report_type=whatsapp</code>
            </a>
            <a className={styles.export} href={exportHref('finance')}>
              <b>Export finance CSV</b>
              <code>report_type=finance</code>
            </a>
          </div>
        </section>

        <ReportTabs
          initial={params.tab}
          tabs={[
            {
              id: 'performance',
              label: 'Performance',
              sub: 'Campaigns · affiliates · rotators',
              content: <PerformancePanel report={performance} params={params} timezone={timezone} now={now} showCompany={showCompany} />,
            },
            { id: 'tracking', label: 'Tracking', sub: 'Postbacks · rotators', content: trackingPanel },
            { id: 'whatsapp', label: 'WhatsApp', sub: 'Notification outcomes', content: whatsappPanel },
            { id: 'finance', label: 'Finance', sub: 'Invoices · payments', content: financePanel },
            {
              id: 'catalog',
              label: 'Metric catalog',
              sub: `${catalog.metrics.length} definitions`,
              content: (
                <MetricCatalog
                  metrics={catalog.metrics.map((m) => ({ id: m.id, name: m.name, source: m.source, formula: m.formula, dedupe: m.dedupe, affiliate_visible: m.affiliate_visible }))}
                />
              ),
            },
          ]}
        />

        <p className={styles.scheduled}>
          <b>Scheduled reports</b>
          <span>{catalog.scheduled_reports_approved ? 'Enabled.' : 'Not enabled — exports are on demand only.'}</span>
        </p>
      </div>
    </ClearAdminShell>
  );
}
