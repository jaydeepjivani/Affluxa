import Link from 'next/link';
import { redirect, notFound } from 'next/navigation';
import {
  AdminShell,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
} from '@affluxa/ui';
import { trackingSummary } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import {
  getLeadDetail,
  leadDynamicFieldsForUi,
} from '@/lib/leads/lead-service';

type Params = Promise<{ id: string }>;

export default async function LeadDetailPage({ params }: { params: Params }) {
  let actorId: string;
  try {
    const profile = await requirePermission('leads.read');
    actorId = profile.id;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const { id } = await params;
  const result = await getLeadDetail(id, actorId);
  if (!result.ok) {
    if (result.status === 404) notFound();
    return (
      <AdminShell>
        <ErrorState title="Unable to load lead" detail={result.error} />
      </AdminShell>
    );
  }

  const lead = result.value;
  const fields = leadDynamicFieldsForUi(lead);

  return (
    <AdminShell>
      <PageHeader
        title={`Lead ${lead.external_lead_id}`}
        description="Complete projection, dynamic fields, status/payout history. PII access is audited."
        actions={<Link href="/leads">Back to leads</Link>}
      />

      <section style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.1rem' }}>Summary</h2>
        <dl
          style={{
            display: 'grid',
            gridTemplateColumns: '12rem 1fr',
            gap: '0.35rem 1rem',
          }}
        >
          <dt>Status</dt>
          <dd>{lead.status}</dd>
          <dt>Integration</dt>
          <dd>{lead.integration_id}</dd>
          <dt>Campaign (external)</dt>
          <dd>{lead.campaign_external_id ?? '—'}</dd>
          <dt>Affiliate (external)</dt>
          <dd>{lead.affiliate_external_id ?? '—'}</dd>
          <dt>Region / Country</dt>
          <dd>
            {[lead.region, lead.country].filter(Boolean).join(' / ') || '—'}
          </dd>
          <dt>Payout</dt>
          <dd>
            {lead.payout == null
              ? '—'
              : `${lead.payout} ${lead.currency ?? ''}`.trim()}
          </dd>
          <dt>Filter reason</dt>
          <dd>{lead.filter_reason ?? '—'}</dd>
          <dt>Tracking</dt>
          <dd>{trackingSummary(lead.tracking)}</dd>
          <dt>Last event</dt>
          <dd>
            {lead.last_event_id ?? '—'} @ {lead.last_event_occurred_at ?? '—'}
          </dd>
        </dl>
      </section>

      <section style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.1rem' }}>Dynamic fields</h2>
        {fields.length === 0 ? (
          <EmptyState title="No dynamic fields" detail="fields JSONB is empty." />
        ) : (
          <DataTable caption="Campaign-specific fields" headers={['Key', 'Value']}>
            {fields.map((entry) => (
              <tr key={entry.key}>
                <td style={{ padding: '0.5rem' }}>
                  <code>{entry.key}</code>
                </td>
                <td style={{ padding: '0.5rem', wordBreak: 'break-word' }}>
                  {entry.value}
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>

      <section style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.1rem' }}>Status history</h2>
        {lead.status_history.length === 0 ? (
          <EmptyState title="No status history" detail="Events append immutable history." />
        ) : (
          <DataTable
            caption="Status history"
            headers={['From', 'To', 'Event', 'Occurred']}
          >
            {lead.status_history.map((row) => (
              <tr key={row.id}>
                <td style={{ padding: '0.5rem' }}>{row.from_status ?? '—'}</td>
                <td style={{ padding: '0.5rem' }}>{row.to_status}</td>
                <td style={{ padding: '0.5rem' }}>{row.event_id}</td>
                <td style={{ padding: '0.5rem' }}>{row.occurred_at}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>

      <section style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.1rem' }}>Payout history</h2>
        {lead.payout_history.length === 0 ? (
          <EmptyState title="No payout history" detail="Payout updates appear here." />
        ) : (
          <DataTable
            caption="Payout history"
            headers={['Payout', 'Currency', 'Event', 'Occurred']}
          >
            {lead.payout_history.map((row) => (
              <tr key={row.id}>
                <td style={{ padding: '0.5rem' }}>{row.payout}</td>
                <td style={{ padding: '0.5rem' }}>{row.currency ?? '—'}</td>
                <td style={{ padding: '0.5rem' }}>{row.event_id}</td>
                <td style={{ padding: '0.5rem' }}>{row.occurred_at}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: '1.1rem' }}>Filter logs</h2>
        {lead.filter_logs.length === 0 ? (
          <EmptyState title="No filter logs" detail="Filtered events record reasons here." />
        ) : (
          <DataTable caption="Filter logs" headers={['Reason', 'Event', 'Occurred']}>
            {lead.filter_logs.map((row) => (
              <tr key={row.id}>
                <td style={{ padding: '0.5rem' }}>{row.filter_reason}</td>
                <td style={{ padding: '0.5rem' }}>{row.event_id}</td>
                <td style={{ padding: '0.5rem' }}>{row.occurred_at}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>
    </AdminShell>
  );
}
