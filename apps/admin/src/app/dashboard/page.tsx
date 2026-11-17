import { redirect } from 'next/navigation';
import {
  AdminShell,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
} from '@affluxa/ui';
import { signOut } from '@/app/auth/actions';
import { requirePermission } from '@/lib/auth/authorize';
import { getAdminDashboardSummary } from '@/lib/analytics/analytics-service';

type SearchParams = Promise<{ period?: string }>;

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

  return (
    <AdminShell>
      <PageHeader
        title="Dashboard"
        description={`Platform performance · signed in as ${profile.display_name || profile.email || profile.id} (${profile.role}).`}
        actions={
          <form action={signOut}>
            <button type="submit">Sign out</button>
          </form>
        }
      />

      <form
        method="get"
        style={{
          display: 'flex',
          gap: '0.75rem',
          flexWrap: 'wrap',
          marginBottom: '1rem',
        }}
      >
        <label>
          Period
          <select
            name="period"
            defaultValue={period}
            style={{ display: 'block', marginTop: '0.25rem' }}
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="all_time">All time</option>
          </select>
        </label>
        <div style={{ alignSelf: 'end' }}>
          <button type="submit">Apply</button>
        </div>
        <div style={{ alignSelf: 'end' }}>
          <a href={`/api/analytics/export?report_type=admin_dashboard&period=${encodeURIComponent(period)}`}>
            Export CSV
          </a>
        </div>
      </form>

      {!result.ok ? (
        <ErrorState title="Unable to load dashboard" detail={result.error} />
      ) : result.value.totals.sent === 0 &&
        result.value.finance.invoice_count === 0 &&
        result.value.rotator.total_clicks === 0 &&
        result.value.whatsapp.log_attempts === 0 &&
        result.value.whatsapp.queued === 0 ? (
        <EmptyState
          title="No activity in this period"
          detail="Lead, rotator, WhatsApp and finance summaries appear here once data is synchronized."
        />
      ) : (
        <>
          <DataTable
            caption={`Platform totals (${result.value.timezone}, ${result.value.currency})`}
            headers={[
              'Sent',
              'Accepted',
              'Sold',
              'Filtered',
              'Payout',
              'Sell rate',
            ]}
          >
            <tr>
              <td style={{ padding: '0.5rem' }}>{result.value.totals.sent}</td>
              <td style={{ padding: '0.5rem' }}>
                {result.value.totals.accepted}
              </td>
              <td style={{ padding: '0.5rem' }}>{result.value.totals.sold}</td>
              <td style={{ padding: '0.5rem' }}>
                {result.value.totals.filtered}
              </td>
              <td style={{ padding: '0.5rem' }}>
                {result.value.totals.payout.toFixed(2)}
              </td>
              <td style={{ padding: '0.5rem' }}>
                {result.value.totals.sell_rate == null
                  ? '—'
                  : `${(result.value.totals.sell_rate * 100).toFixed(1)}%`}
              </td>
            </tr>
          </DataTable>

          <DataTable
            caption="Rotator / finance / WhatsApp snapshot"
            headers={[
              'Rotator clicks',
              'Rotator accepted',
              'Invoices',
              'Paid amount',
              'WA delivered',
              'WA failed',
            ]}
          >
            <tr>
              <td style={{ padding: '0.5rem' }}>
                {result.value.rotator.total_clicks}
              </td>
              <td style={{ padding: '0.5rem' }}>
                {result.value.rotator.total_accepted}
              </td>
              <td style={{ padding: '0.5rem' }}>
                {result.value.finance.invoice_count}
              </td>
              <td style={{ padding: '0.5rem' }}>
                {result.value.finance.paid_amount.toFixed(2)}
              </td>
              <td style={{ padding: '0.5rem' }}>
                {result.value.whatsapp.delivered}
              </td>
              <td style={{ padding: '0.5rem' }}>
                {result.value.whatsapp.failed}
              </td>
            </tr>
          </DataTable>

          {result.value.by_affiliate.length > 0 ? (
            <DataTable
              caption="Top affiliates"
              headers={['Affiliate', 'Sent', 'Accepted', 'Sold', 'Payout']}
            >
              {result.value.by_affiliate.slice(0, 10).map((row) => (
                <tr key={row.affiliate_id}>
                  <td style={{ padding: '0.5rem', fontFamily: 'monospace' }}>
                    {row.affiliate_id.slice(0, 8)}…
                  </td>
                  <td style={{ padding: '0.5rem' }}>{row.sent}</td>
                  <td style={{ padding: '0.5rem' }}>{row.accepted}</td>
                  <td style={{ padding: '0.5rem' }}>{row.sold}</td>
                  <td style={{ padding: '0.5rem' }}>
                    {row.payout.toFixed(2)}
                  </td>
                </tr>
              ))}
            </DataTable>
          ) : null}

          {!result.value.reconciles ? (
            <ErrorState
              title="Reconciliation warning"
              detail="Dashboard breakdowns do not sum to platform totals. Investigate source data."
            />
          ) : null}
        </>
      )}
    </AdminShell>
  );
}
