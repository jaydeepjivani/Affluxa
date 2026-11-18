import { redirect } from 'next/navigation';
import {
  AdminShell,
  Badge,
  Button,
  ButtonLink,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  KeyValueList,
  PageHeader,
  StatCard,
} from '@affluxa/ui';
import { signOut } from '@/app/auth/actions';
import { requirePermission } from '@/lib/auth/authorize';
import { getAdminDashboardSummary } from '@/lib/analytics/analytics-service';
import {
  firstName,
  formatCount,
  formatDate,
  formatMoney,
  formatRate,
  greetingFor,
} from '@/lib/format';

type SearchParams = Promise<{ period?: string }>;

const PERIODS = [
  { value: 'daily', label: 'Today' },
  { value: 'weekly', label: 'This week' },
  { value: 'monthly', label: 'This month' },
  { value: 'all_time', label: 'All time' },
] as const;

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
  const result = await getAdminDashboardSummary({ period });

  const userName = profile.display_name || profile.email || profile.id;
  const activePeriod = result.ok ? result.value.period : period;
  const periodLabel =
    PERIODS.find((option) => option.value === activePeriod)?.label ?? 'Today';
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
    <AdminShell
      activeHref="/dashboard"
      user={{ name: userName, detail: profile.role }}
      topbar="Dashboard"
      topbarActions={
        <form action={signOut}>
          <Button type="submit" variant="ghost" size="sm">
            Sign out
          </Button>
        </form>
      }
    >
      <PageHeader
        eyebrow={periodLabel}
        title={`${greetingFor(timezone)}, ${firstName(userName)}`}
        description={`Platform performance across every partner · signed in as ${userName} (${profile.role}).`}
        actions={
          <ButtonLink href={exportHref} variant="secondary">
            Export CSV
          </ButtonLink>
        }
      />

      <nav aria-label="Reporting period" style={{ marginBottom: 'var(--space-6)' }}>
        <div className="afx-segmented">
          {PERIODS.map((option) => (
            <a
              key={option.value}
              href={`/dashboard?period=${option.value}`}
              className="afx-segment"
              aria-current={option.value === activePeriod ? 'page' : undefined}
            >
              {option.label}
            </a>
          ))}
        </div>
      </nav>

      {!result.ok ? (
        <ErrorState title="Unable to load dashboard" detail={result.error} />
      ) : isEmpty ? (
        <EmptyState
          title="No activity in this period"
          detail="Lead, rotator, WhatsApp and finance summaries appear here once data is synchronized."
        />
      ) : (
        <DashboardBody summary={result.value} periodLabel={periodLabel} />
      )}
    </AdminShell>
  );
}

type Summary = Extract<
  Awaited<ReturnType<typeof getAdminDashboardSummary>>,
  { ok: true }
>['value'];

function DashboardBody({
  summary,
  periodLabel,
}: {
  summary: Summary;
  periodLabel: string;
}) {
  const { totals, rotator, finance, whatsapp, currency, timezone } = summary;
  const money = (value: number) => formatMoney(value, currency);
  const start = formatDate(summary.period_start, timezone);
  const end = formatDate(summary.period_end, timezone);
  const range = start && end ? (start === end ? start : `${start} – ${end}`) : periodLabel;
  const acceptRate = totals.sent > 0 ? totals.accepted / totals.sent : null;
  const trends = summary.trends.slice(-14).reverse();

  return (
    <>
      {!summary.reconciles ? (
        <div style={{ marginBottom: 'var(--space-6)' }}>
          <ErrorState
            title="Reconciliation warning"
            detail="Dashboard breakdowns do not sum to platform totals. Investigate source data."
          />
        </div>
      ) : null}

      <section aria-label="Lead totals" className="afx-stat-grid">
        <StatCard
          highlight
          label="Payout"
          value={money(totals.payout)}
          hint={`${range} · ${timezone}`}
        />
        <StatCard label="Leads sent" value={formatCount(totals.sent)} hint={periodLabel} />
        <StatCard
          label="Accepted"
          value={formatCount(totals.accepted)}
          hint={`${formatRate(acceptRate)} of sent`}
        />
        <StatCard
          label="Sold"
          value={formatCount(totals.sold)}
          hint={`Sell rate ${formatRate(totals.sell_rate)}`}
        />
        <StatCard label="Filtered" value={formatCount(totals.filtered)} hint="Rejected by filters" />
      </section>

      <section aria-label="Channel snapshot" className="afx-section afx-section-grid">
        <Card
          title="Link rotators"
          description="Clicks routed through rotators"
          actions={<a href="/rotators">View</a>}
        >
          <KeyValueList
            items={[
              { label: 'Clicks', value: formatCount(rotator.total_clicks) },
              { label: 'Accepted', value: formatCount(rotator.total_accepted) },
              { label: 'Sold', value: formatCount(rotator.total_sold) },
              { label: 'Fallback clicks', value: formatCount(rotator.fallback_clicks) },
              { label: 'Conversion', value: formatRate(rotator.conversion_rate) },
            ]}
          />
        </Card>
        <Card
          title="Finance"
          description={`Invoices and payments · ${currency}`}
          actions={<a href="/invoices">View</a>}
        >
          <KeyValueList
            items={[
              { label: 'Invoices', value: formatCount(finance.invoice_count) },
              { label: 'Invoiced', value: money(finance.invoice_amount_sum) },
              { label: 'Paid invoices', value: formatCount(finance.paid_count) },
              { label: 'Paid amount', value: money(finance.paid_amount) },
            ]}
          />
        </Card>
        <Card
          title="WhatsApp"
          description="Notification delivery"
          actions={
            whatsapp.failed + whatsapp.dead_letter > 0 ? (
              <Badge tone="danger" dot>
                {formatCount(whatsapp.failed + whatsapp.dead_letter)} need attention
              </Badge>
            ) : (
              <a href="/whatsapp">View</a>
            )
          }
        >
          <KeyValueList
            items={[
              { label: 'Delivered', value: formatCount(whatsapp.delivered) },
              { label: 'Sent', value: formatCount(whatsapp.sent) },
              {
                label: 'Queued',
                value: formatCount(whatsapp.queued + whatsapp.processing),
              },
              { label: 'Failed', value: formatCount(whatsapp.failed) },
              { label: 'Dead letter', value: formatCount(whatsapp.dead_letter) },
            ]}
          />
        </Card>
      </section>

      <div className="afx-section afx-section-grid afx-section-grid--wide">
        {summary.by_affiliate.length > 0 ? (
          <DataTable
            caption="Top affiliates"
            description={`By leads sent · ${periodLabel.toLowerCase()}`}
            headers={[
              'Affiliate',
              { label: 'Sent', numeric: true },
              { label: 'Accepted', numeric: true },
              { label: 'Sold', numeric: true },
              { label: 'Payout', numeric: true },
            ]}
            actions={<a href="/affiliates">All affiliates</a>}
          >
            {summary.by_affiliate.slice(0, 10).map((row) => (
              <tr key={row.affiliate_id}>
                <td>
                  <a className="afx-mono" href={`/affiliates/${row.affiliate_id}`}>
                    {row.affiliate_id.slice(0, 8)}…
                  </a>
                </td>
                <td className="is-num">{formatCount(row.sent)}</td>
                <td className="is-num">{formatCount(row.accepted)}</td>
                <td className="is-num">{formatCount(row.sold)}</td>
                <td className="is-num">{money(row.payout)}</td>
              </tr>
            ))}
          </DataTable>
        ) : null}

        {summary.by_campaign.length > 0 ? (
          <DataTable
            caption="Top campaigns"
            description={`By leads sent · ${periodLabel.toLowerCase()}`}
            headers={[
              'Campaign',
              { label: 'Sent', numeric: true },
              { label: 'Sold', numeric: true },
              { label: 'Payout', numeric: true },
            ]}
            actions={<a href="/campaigns">All campaigns</a>}
          >
            {summary.by_campaign.slice(0, 10).map((row) => (
              <tr key={row.campaign_id}>
                <td>
                  <a className="afx-mono" href={`/campaigns/${row.campaign_id}`}>
                    {row.campaign_id.slice(0, 8)}…
                  </a>
                </td>
                <td className="is-num">{formatCount(row.sent)}</td>
                <td className="is-num">{formatCount(row.sold)}</td>
                <td className="is-num">{money(row.payout)}</td>
              </tr>
            ))}
          </DataTable>
        ) : null}
      </div>

      {trends.length > 1 ? (
        <div className="afx-section">
          <DataTable
            caption="Daily trend"
            description={`Most recent ${trends.length} days · ${timezone}`}
            headers={[
              'Date',
              { label: 'Sent', numeric: true },
              { label: 'Accepted', numeric: true },
              { label: 'Sold', numeric: true },
              { label: 'Payout', numeric: true },
            ]}
          >
            {trends.map((point) => (
              <tr key={point.date}>
                <td>{formatDate(point.date, 'UTC') ?? point.date}</td>
                <td className="is-num">{formatCount(point.sent)}</td>
                <td className="is-num">{formatCount(point.accepted)}</td>
                <td className="is-num">{formatCount(point.sold)}</td>
                <td className="is-num">{money(point.payout)}</td>
              </tr>
            ))}
          </DataTable>
        </div>
      ) : null}
    </>
  );
}
