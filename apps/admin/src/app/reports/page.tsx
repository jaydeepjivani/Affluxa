import { redirect } from 'next/navigation';
import {
  AdminShell,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import {
  getFinanceAnalyticsReport,
  getTrackingAnalyticsReport,
  getWhatsAppAnalyticsReport,
  listMetricCatalog,
} from '@/lib/analytics/analytics-service';

export default async function ReportsPage() {
  try {
    await requirePermission('reports.read');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const catalog = listMetricCatalog();
  const tracking = await getTrackingAnalyticsReport({});
  const whatsapp = await getWhatsAppAnalyticsReport();
  const finance = await getFinanceAnalyticsReport();

  return (
    <AdminShell>
      <PageHeader
        title="Reports"
        description="Rotator, tracking, WhatsApp and finance summaries with CSV export. Scheduled reports are not enabled."
      />

      <p style={{ marginBottom: '1rem' }}>
        <a href="/api/analytics/export?report_type=rotator_tracking">
          Export tracking CSV
        </a>
        {' · '}
        <a href="/api/analytics/export?report_type=whatsapp">
          Export WhatsApp CSV
        </a>
        {' · '}
        <a href="/api/analytics/export?report_type=finance">
          Export finance CSV
        </a>
      </p>

      <DataTable
        caption={`Metric catalog (${catalog.value.metrics.length} definitions)`}
        headers={['ID', 'Name', 'Source', 'Affiliate visible']}
      >
        {catalog.value.metrics.slice(0, 12).map((metric) => (
          <tr key={metric.id}>
            <td style={{ padding: '0.5rem', fontFamily: 'monospace' }}>
              {metric.id}
            </td>
            <td style={{ padding: '0.5rem' }}>{metric.name}</td>
            <td style={{ padding: '0.5rem' }}>{metric.source}</td>
            <td style={{ padding: '0.5rem' }}>
              {metric.affiliate_visible ? 'yes' : 'no'}
            </td>
          </tr>
        ))}
      </DataTable>

      {!tracking.ok ? (
        <ErrorState title="Tracking report failed" detail={tracking.error} />
      ) : (
        <DataTable
          caption="Postback / rotator tracking"
          headers={[
            'Postback success',
            'Postback failed',
            'Success rate',
            'Rotator clicks',
            'Rotator accepted',
          ]}
        >
          <tr>
            <td style={{ padding: '0.5rem' }}>
              {tracking.value.postbacks.success}
            </td>
            <td style={{ padding: '0.5rem' }}>
              {tracking.value.postbacks.failed}
            </td>
            <td style={{ padding: '0.5rem' }}>
              {tracking.value.postbacks.success_rate == null
                ? '—'
                : `${(tracking.value.postbacks.success_rate * 100).toFixed(1)}%`}
            </td>
            <td style={{ padding: '0.5rem' }}>
              {tracking.value.rotator?.total_clicks ?? 0}
            </td>
            <td style={{ padding: '0.5rem' }}>
              {tracking.value.rotator?.total_accepted ?? 0}
            </td>
          </tr>
        </DataTable>
      )}

      {!whatsapp.ok ? (
        <ErrorState title="WhatsApp report failed" detail={whatsapp.error} />
      ) : (
        <DataTable
          caption="WhatsApp notification outcomes"
          headers={[
            'Queued',
            'Accepted',
            'Delivered',
            'Failed',
            'Dead letter',
            'Log attempts',
          ]}
        >
          <tr>
            <td style={{ padding: '0.5rem' }}>{whatsapp.value.queued}</td>
            <td style={{ padding: '0.5rem' }}>{whatsapp.value.accepted}</td>
            <td style={{ padding: '0.5rem' }}>{whatsapp.value.delivered}</td>
            <td style={{ padding: '0.5rem' }}>{whatsapp.value.failed}</td>
            <td style={{ padding: '0.5rem' }}>{whatsapp.value.dead_letter}</td>
            <td style={{ padding: '0.5rem' }}>{whatsapp.value.log_attempts}</td>
          </tr>
        </DataTable>
      )}

      {!finance.ok ? (
        <ErrorState title="Finance report failed" detail={finance.error} />
      ) : finance.value.invoice_count === 0 ? (
        <EmptyState
          title="No invoices yet"
          detail="Finance report totals appear after invoice generation."
        />
      ) : (
        <DataTable
          caption={`Finance summary (${finance.value.currency})`}
          headers={[
            'Invoices',
            'Amount sum',
            'Paid count',
            'Paid amount',
            'Pending payment',
          ]}
        >
          <tr>
            <td style={{ padding: '0.5rem' }}>
              {finance.value.invoice_count}
            </td>
            <td style={{ padding: '0.5rem' }}>
              {finance.value.invoice_amount_sum.toFixed(2)}
            </td>
            <td style={{ padding: '0.5rem' }}>{finance.value.paid_count}</td>
            <td style={{ padding: '0.5rem' }}>
              {finance.value.paid_amount.toFixed(2)}
            </td>
            <td style={{ padding: '0.5rem' }}>
              {finance.value.pending_payment_count}
            </td>
          </tr>
        </DataTable>
      )}
    </AdminShell>
  );
}
