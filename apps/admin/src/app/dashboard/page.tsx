import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { AdminDashboardSummary } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { getAdminDashboardSummary } from '@/lib/analytics/analytics-service';
import { loadRecordNames } from '@/lib/analytics/record-names';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { firstName, formatCount, formatDate, formatMoney, formatRate, greetingFor } from '@/lib/format';
import { attentionItems, fillTrendDays, leadFunnel } from '@/lib/analytics/dashboard-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DashboardTrend, type TotalCard, type TrendPoint } from '@/components/dashboard-trend';
import ui from '../clear-ui.module.css';
import styles from './dashboard.module.css';

type SearchParams = Promise<{ period?: string }>;
type Result = Awaited<ReturnType<typeof getAdminDashboardSummary>>;
type Ref = { id: string; name: string };

const PERIODS = [
  { value: 'daily', label: 'Today' },
  { value: 'weekly', label: 'This week' },
  { value: 'monthly', label: 'This month' },
  { value: 'all_time', label: 'All time' },
] as const;

const FUNNEL_COLORS: Record<string, string> = {
  sold: 'var(--p-ok)',
  accepted: 'var(--p-acc)',
  filtered: 'var(--p-bad)',
  open: 'var(--p-line-strong)',
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  let profile;
  try {
    profile = await requirePermission('reports.read');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    if (message === 'FORBIDDEN' || message === 'INACTIVE') {
      redirect('/login?error=forbidden');
    }
    throw error;
  }

  const params = await searchParams;
  const period = params.period ?? 'daily';
  const [result, locale] = await Promise.all([getAdminDashboardSummary({ period }), loadAdminLocale()]);
  const names = result.ok
    ? await loadRecordNames(
        result.value.by_affiliate.map((row) => row.affiliate_id),
        result.value.by_campaign.map((row) => row.campaign_id),
      )
    : { affiliates: [], campaigns: [] };

  return (
    <DashboardScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      period={period}
      result={result}
      affiliates={names.affiliates}
      campaigns={names.campaigns}
    />
  );
}

export function DashboardScreen({
  user,
  brand,
  period,
  result,
  affiliates,
  campaigns,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  period: string;
  result: Result;
  affiliates: Ref[];
  campaigns: Ref[];
}) {
  const activePeriod = result.ok ? result.value.period : period;
  const periodLabel = PERIODS.find((option) => option.value === activePeriod)?.label ?? 'Today';
  const timezone = result.ok ? result.value.timezone : 'UTC';
  const exportHref = `/api/analytics/export?report_type=admin_dashboard&period=${encodeURIComponent(period)}`;

  const isEmpty =
    result.ok &&
    result.value.totals.sent === 0 &&
    result.value.finance.invoice_count === 0 &&
    result.value.rotator.total_clicks === 0 &&
    result.value.whatsapp.log_attempts === 0 &&
    result.value.whatsapp.queued === 0;

  return (
    <ClearAdminShell brand={brand} activeHref="/dashboard" user={user} crumbs={[{ label: 'Overview' }, { label: 'Dashboard' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <span className={ui.eyebrow}>{periodLabel}</span>
            <h1 className={ui.title}>
              {greetingFor(timezone)}, {firstName(user.name)}
            </h1>
            <p className={ui.lede}>
              Platform performance across every partner · signed in as {user.name} ({user.detail}).
            </p>
          </div>
          <div className={ui.headerActions}>
            <nav aria-label="Reporting period" className={styles.periods}>
              {PERIODS.map((option) => (
                <a key={option.value} href={`/dashboard?period=${option.value}`} aria-current={option.value === activePeriod ? 'page' : undefined}>
                  {option.label}
                </a>
              ))}
            </nav>
            <a href={exportHref} className={ui.btn}>
              Export CSV
            </a>
          </div>
        </header>

        {!result.ok ? (
          <div className={ui.errorBox} role="alert">
            <b>Unable to load dashboard</b>
            <p>{result.error}</p>
          </div>
        ) : isEmpty ? (
          <section className={ui.card}>
            <div className={ui.empty}>
              <b>No activity in this period</b>
              <p>Lead, rotator, WhatsApp and finance summaries appear here once data is synchronized.</p>
            </div>
          </section>
        ) : (
          <DashboardBody summary={result.value} periodLabel={periodLabel} affiliates={affiliates} campaigns={campaigns} />
        )}
      </div>
    </ClearAdminShell>
  );
}

function DashboardBody({
  summary,
  periodLabel,
  affiliates,
  campaigns,
}: {
  summary: AdminDashboardSummary;
  periodLabel: string;
  affiliates: Ref[];
  campaigns: Ref[];
}) {
  const { totals, rotator, finance, whatsapp, currency, timezone } = summary;
  const money = (value: number) => formatMoney(value, currency);
  const start = formatDate(summary.period_start, timezone);
  const end = formatDate(summary.period_end, timezone);
  const range = start && end ? (start === end ? start : `${start} – ${end}`) : periodLabel;
  const acceptRate = totals.sent > 0 ? totals.accepted / totals.sent : null;
  const affiliateName = new Map(affiliates.map((a) => [a.id, a.name]));
  const campaignName = new Map(campaigns.map((c) => [c.id, c.name]));
  const attention = attentionItems(summary);
  const funnel = leadFunnel(totals);
  const paidShare = finance.invoice_amount_sum > 0 ? Math.min(1, finance.paid_amount / finance.invoice_amount_sum) : 0;
  const waAttention = whatsapp.failed + whatsapp.dead_letter;

  const totalCards: TotalCard[] = [
    { key: 'payout', label: 'Payout', value: money(totals.payout), hint: `${range} · ${timezone}` },
    { key: 'sent', label: 'Leads sent', value: formatCount(totals.sent), hint: periodLabel },
    { key: 'accepted', label: 'Accepted', value: formatCount(totals.accepted), hint: `${formatRate(acceptRate)} of sent` },
    { key: 'sold', label: 'Sold', value: formatCount(totals.sold), hint: `Sell rate ${formatRate(totals.sell_rate)}` },
    { key: 'filtered', label: 'Filtered', value: formatCount(totals.filtered), hint: 'Rejected by filters' },
  ];
  const points: TrendPoint[] = fillTrendDays(summary.trends, 14).map((point) => ({
    date: point.date,
    label: formatDate(point.date, 'UTC') ?? point.date,
    values: { payout: point.payout, sent: point.sent, accepted: point.accepted, sold: point.sold, filtered: point.filtered },
    formatted: {
      payout: money(point.payout),
      sent: formatCount(point.sent),
      accepted: formatCount(point.accepted),
      sold: formatCount(point.sold),
      filtered: formatCount(point.filtered),
    },
  }));

  return (
    <>
      {!summary.reconciles ? (
        <p className={styles.recWarn} role="alert">
          <b>Reconciliation warning</b>
          <span>Dashboard breakdowns do not sum to platform totals. Investigate source data.</span>
          <Link href="/audit-logs" className={`${ui.cardLink} ${ui.pushRight}`}>
            Open audit log →
          </Link>
        </p>
      ) : null}

      <DashboardTrend totals={totalCards} points={points} range={`${range} · ${timezone} · ${currency}`} />

      <section className={ui.card} aria-labelledby="dash-funnel">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="dash-funnel">
            Where sent leads ended up
          </h2>
          <span className={ui.cardNote}>{formatCount(totals.sent)} sent</span>
        </div>
        <div className={styles.funnel} role="img" aria-label={funnel.map((p) => `${p.label} ${formatCount(p.value)}`).join(', ')}>
          {funnel.map((part) => (part.value ? <span key={part.key} style={{ width: `${part.share * 100}%`, background: FUNNEL_COLORS[part.key] }} /> : null))}
        </div>
        <ul className={styles.legend}>
          {funnel.map((part) => (
            <li key={part.key}>
              <span className={styles.swatch} style={{ background: FUNNEL_COLORS[part.key] }} aria-hidden="true" />
              {part.label} <b>{formatCount(part.value)}</b>
            </li>
          ))}
        </ul>
      </section>

      <div className={styles.grid3}>
        <section className={ui.card} aria-labelledby="dash-attn">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="dash-attn">
              Needs attention
            </h2>
            <span className={ui.tabCount}>{attention.length}</span>
          </div>
          {attention.length ? (
            <ul className={styles.attn}>
              {attention.map((item) => (
                <li key={item.title}>
                  <Link href={item.href} className={styles.attnItem}>
                    <span className={`${styles.dot} ${item.tone === 'bad' ? styles.dotBad : styles.dotWarn}`} aria-hidden="true" />
                    <span>
                      <b>{item.title}</b>
                      <span className={ui.sub} style={{ display: 'block' }}>
                        {item.detail}
                      </span>
                    </span>
                    <span>{item.cta} →</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className={ui.note}>Nothing needs attention right now.</p>
          )}
        </section>

        <section className={ui.card} aria-labelledby="dash-rot">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="dash-rot">
              Link rotators
            </h2>
            <Link href="/rotators" className={ui.cardLink}>
              View
            </Link>
          </div>
          <span className={ui.sub}>Clicks routed through rotators</span>
          <div className={styles.stats}>
            <div>
              <span>Clicks</span>
              <b>{formatCount(rotator.total_clicks)}</b>
            </div>
            <div>
              <span>Accepted</span>
              <b>{formatCount(rotator.total_accepted)}</b>
            </div>
            <div>
              <span>Sold</span>
              <b>{formatCount(rotator.total_sold)}</b>
            </div>
            <div>
              <span>Fallback clicks</span>
              <b>{formatCount(rotator.fallback_clicks)}</b>
            </div>
            <div>
              <span>Conversion</span>
              <b>{formatRate(rotator.conversion_rate)}</b>
            </div>
          </div>
        </section>

        <section className={ui.card} aria-labelledby="dash-fin">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="dash-fin">
              Finance
            </h2>
            <Link href="/invoices" className={ui.cardLink}>
              View
            </Link>
          </div>
          <span className={ui.sub}>Invoices and payments · {currency}</span>
          <div className={styles.stats}>
            <div>
              <span>Invoiced</span>
              <b>{money(finance.invoice_amount_sum)}</b>
              <small className={ui.sub}>{formatCount(finance.invoice_count)} invoices</small>
            </div>
            <div>
              <span>Paid amount</span>
              <b>{money(finance.paid_amount)}</b>
              <small className={ui.sub}>{formatCount(finance.paid_count)} paid invoices</small>
            </div>
          </div>
          <span className={styles.progress} role="img" aria-label={`${Math.round(paidShare * 100)}% of the invoiced amount is paid`}>
            <span style={{ width: `${paidShare * 100}%` }} />
          </span>
        </section>
      </div>

      <section className={ui.card} aria-labelledby="dash-wa">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="dash-wa">
            WhatsApp
          </h2>
          {waAttention > 0 ? (
            <Link href="/notification-logs?status=failed" className={`${ui.pill} ${ui['tone-bad']} ${styles.pillLink}`}>
              {formatCount(waAttention)} need attention
            </Link>
          ) : (
            <Link href="/whatsapp" className={ui.cardLink}>
              View
            </Link>
          )}
        </div>
        <span className={ui.sub}>Notification delivery · API accepted ≠ delivered</span>
        <div className={styles.stats} style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))' }}>
          <div>
            <span>Delivered</span>
            <b>{formatCount(whatsapp.delivered)}</b>
          </div>
          <div>
            <span>Sent</span>
            <b>{formatCount(whatsapp.sent)}</b>
          </div>
          <div>
            <span>Queued</span>
            <b>{formatCount(whatsapp.queued + whatsapp.processing)}</b>
          </div>
          <div>
            <span>Failed</span>
            <b>{formatCount(whatsapp.failed)}</b>
          </div>
          <div>
            <span>Dead letter</span>
            <b>{formatCount(whatsapp.dead_letter)}</b>
          </div>
        </div>
      </section>

      <div className={ui.split}>
        {summary.by_affiliate.length > 0 ? (
          <section className={ui.card} aria-labelledby="dash-aff">
            <div className={ui.cardHead}>
              <h2 className={ui.cardTitle} id="dash-aff">
                Top affiliates
              </h2>
              <Link href="/affiliates" className={ui.cardLink}>
                All affiliates →
              </Link>
            </div>
            <span className={ui.sub}>By leads sent · {periodLabel.toLowerCase()}</span>
            <div style={{ overflowX: 'auto' }}>
              <table className={`${ui.table} ${styles.board}`} style={{ minWidth: 560 }}>
                <caption className="afx-visually-hidden">Top affiliates</caption>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Affiliate</th>
                    <th scope="col">Sent</th>
                    <th scope="col">Accepted</th>
                    <th scope="col">Sold</th>
                    <th scope="col">Sell rate</th>
                    <th scope="col">Payout</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.by_affiliate.slice(0, 10).map((row, index) => {
                    const named = row.affiliate_id !== 'unknown' ? affiliateName.get(row.affiliate_id) : null;
                    const label = named ?? (row.affiliate_id === 'unknown' ? 'Unattributed' : `${row.affiliate_id.slice(0, 8)}…`);
                    return (
                    <tr key={row.affiliate_id}>
                      <td className={styles.rank}>{index + 1}</td>
                      <td>
                        {row.affiliate_id === 'unknown' ? (
                          <span className={styles.nameCol}>{label}</span>
                        ) : (
                          <Link className={`${styles.nameLink} ${styles.nameCol} ${ui.ellipsis}`} href={`/affiliates/${row.affiliate_id}`}>
                            {label}
                          </Link>
                        )}
                      </td>
                      <td>{formatCount(row.sent)}</td>
                      <td>{formatCount(row.accepted)}</td>
                      <td>{formatCount(row.sold)}</td>
                      <td>{formatRate(row.sent ? row.sold / row.sent : null)}</td>
                      <td>
                        <b>{money(row.payout)}</b>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {summary.by_campaign.length > 0 ? (
          <section className={ui.card} aria-labelledby="dash-cmp">
            <div className={ui.cardHead}>
              <h2 className={ui.cardTitle} id="dash-cmp">
                Top campaigns
              </h2>
              <Link href="/campaigns" className={ui.cardLink}>
                All campaigns →
              </Link>
            </div>
            <span className={ui.sub}>By leads sent · {periodLabel.toLowerCase()}</span>
            <div style={{ overflowX: 'auto' }}>
              <table className={`${ui.table} ${styles.board}`} style={{ minWidth: 380 }}>
                <caption className="afx-visually-hidden">Top campaigns</caption>
                <thead>
                  <tr>
                    <th scope="col">Campaign</th>
                    <th scope="col">Sent</th>
                    <th scope="col">Sold</th>
                    <th scope="col">Payout</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.by_campaign.slice(0, 10).map((row) => {
                    const named = row.campaign_id !== 'unknown' ? campaignName.get(row.campaign_id) : null;
                    const label = named ?? (row.campaign_id === 'unknown' ? 'Unattributed' : `${row.campaign_id.slice(0, 8)}…`);
                    return (
                    <tr key={row.campaign_id}>
                      <td>
                        {row.campaign_id === 'unknown' ? (
                          <span className={styles.nameCol}>{label}</span>
                        ) : (
                          <Link className={`${styles.nameLink} ${styles.nameCol} ${ui.ellipsis}`} href={`/campaigns/${row.campaign_id}`}>
                            {label}
                          </Link>
                        )}
                      </td>
                      <td>{formatCount(row.sent)}</td>
                      <td>{formatCount(row.sold)}</td>
                      <td>
                        <b>{money(row.payout)}</b>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}
      </div>
    </>
  );
}
