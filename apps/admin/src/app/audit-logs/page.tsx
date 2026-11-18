import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import {
  getAuditGovernanceNotes,
  listAuditLogs,
} from '@/lib/audit/audit-service';

type SearchParams = Promise<{
  q?: string;
  resource_type?: string;
  action?: string;
  actor_id?: string;
  correlation_id?: string;
  page?: string;
}>;

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('audit.read');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const governance = getAuditGovernanceNotes();
  const result = await listAuditLogs({
    q: params.q,
    resource_type: params.resource_type,
    action: params.action,
    actor_id: params.actor_id,
    correlation_id: params.correlation_id,
    page: params.page,
  });

  return (
    <AdminShell>
      <PageHeader
        title="Audit logs"
        description={`Search admin actions with redacted metadata. Retention ${governance.retention_days} days. ${governance.tamper_resistance}`}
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
          Search
          <input
            name="q"
            defaultValue={params.q ?? ''}
            style={{ display: 'block', marginTop: '0.25rem' }}
          />
        </label>
        <label>
          Action
          <input
            name="action"
            defaultValue={params.action ?? ''}
            style={{ display: 'block', marginTop: '0.25rem' }}
          />
        </label>
        <label>
          Actor ID
          <input
            name="actor_id"
            defaultValue={params.actor_id ?? ''}
            style={{ display: 'block', marginTop: '0.25rem' }}
          />
        </label>
        <label>
          Correlation ID
          <input
            name="correlation_id"
            defaultValue={params.correlation_id ?? ''}
            style={{ display: 'block', marginTop: '0.25rem' }}
          />
        </label>
        <label>
          Resource type
          <select
            name="resource_type"
            defaultValue={params.resource_type ?? ''}
            style={{ display: 'block', marginTop: '0.25rem' }}
          >
            <option value="">All</option>
            <option value="affiliate_company">affiliate_company</option>
            <option value="campaign">campaign</option>
            <option value="landing_page">landing_page</option>
            <option value="affiliate_campaign">affiliate_campaign</option>
            <option value="campaign_parameter_profile">
              campaign_parameter_profile
            </option>
            <option value="campaign_parameter_mapping">
              campaign_parameter_mapping
            </option>
            <option value="lead">lead</option>
            <option value="rotator">rotator</option>
            <option value="invoice">invoice</option>
            <option value="whatsapp_settings">whatsapp_settings</option>
            <option value="system_settings">system_settings</option>
          </select>
        </label>
        <div style={{ alignSelf: 'end' }}>
          <Button type="submit">Filter</Button>
        </div>
      </form>

      {!result.ok ? (
        <ErrorState title="Unable to load audit logs" detail={result.error} />
      ) : result.value.items.length === 0 ? (
        <EmptyState
          title="No audit events"
          detail="Sensitive edits will appear here with redacted metadata."
        />
      ) : (
        <>
          <DataTable
            caption={`Audit events (page ${result.value.page}/${result.value.totalPages})`}
            headers={[
              'When',
              'Action',
              'Resource',
              'Actor',
              'Correlation',
              'Before → After',
              'Metadata',
            ]}
          >
            {result.value.items.map((row) => (
              <tr key={row.id}>
                <td style={{ padding: '0.5rem' }}>
                  {new Date(row.created_at).toLocaleString('en-IN', {
                    timeZone: 'Asia/Calcutta',
                  })}
                </td>
                <td style={{ padding: '0.5rem' }}>{row.action}</td>
                <td style={{ padding: '0.5rem' }}>
                  {row.resource_type}
                  {row.resource_id ? `:${row.resource_id.slice(0, 8)}` : ''}
                </td>
                <td style={{ padding: '0.5rem', fontFamily: 'monospace' }}>
                  {row.actor_id ? `${row.actor_id.slice(0, 8)}…` : '—'}
                </td>
                <td style={{ padding: '0.5rem', fontFamily: 'monospace' }}>
                  {row.correlation_id ?? '—'}
                </td>
                <td style={{ padding: '0.5rem', maxWidth: '14rem' }}>
                  <code style={{ fontSize: '0.75rem' }}>
                    {(row.before_summary ?? '—') +
                      ' → ' +
                      (row.after_summary ?? '—')}
                  </code>
                </td>
                <td style={{ padding: '0.5rem', maxWidth: '16rem' }}>
                  <code style={{ fontSize: '0.8rem' }}>
                    {JSON.stringify(row.metadata)}
                  </code>
                </td>
              </tr>
            ))}
          </DataTable>
          <nav
            aria-label="Pagination"
            style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}
          >
            {result.value.page > 1 ? (
              <a
                href={`?page=${result.value.page - 1}&q=${encodeURIComponent(params.q ?? '')}&resource_type=${encodeURIComponent(params.resource_type ?? '')}&action=${encodeURIComponent(params.action ?? '')}&actor_id=${encodeURIComponent(params.actor_id ?? '')}&correlation_id=${encodeURIComponent(params.correlation_id ?? '')}`}
              >
                Previous
              </a>
            ) : null}
            {result.value.page < result.value.totalPages ? (
              <a
                href={`?page=${result.value.page + 1}&q=${encodeURIComponent(params.q ?? '')}&resource_type=${encodeURIComponent(params.resource_type ?? '')}&action=${encodeURIComponent(params.action ?? '')}&actor_id=${encodeURIComponent(params.actor_id ?? '')}&correlation_id=${encodeURIComponent(params.correlation_id ?? '')}`}
              >
                Next
              </a>
            ) : null}
          </nav>
        </>
      )}
    </AdminShell>
  );
}
