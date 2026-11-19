import { redirect } from 'next/navigation';
import {
  AdminShell,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  PaginationBar,
  TableToolbar,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import {
  getAuditGovernanceNotes,
  listAuditLogs,
} from '@/lib/audit/audit-service';
import { tableHrefFactory } from '@/lib/table-query';

type SearchParams = Promise<{
  q?: string;
  resource_type?: string;
  action?: string;
  actor_id?: string;
  correlation_id?: string;
  page?: string;
  pageSize?: string;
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
    pageSize: params.pageSize,
  });
  const query = {
    q: params.q,
    resource_type: params.resource_type,
    action: params.action,
    actor_id: params.actor_id,
    correlation_id: params.correlation_id,
    pageSize: params.pageSize,
  };

  return (
    <AdminShell>
      <PageHeader
        title="Audit logs"
        description={`Search admin actions with redacted metadata. Retention ${governance.retention_days} days. ${governance.tamper_resistance}`}
      />

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="Search logs"
        pageSize={result.ok ? result.value.pageSize : 25}
        filters={[
          {
            name: 'action',
            label: 'Action',
            defaultValue: params.action ?? '',
          },
          {
            name: 'actor_id',
            label: 'Actor ID',
            defaultValue: params.actor_id ?? '',
          },
          {
            name: 'correlation_id',
            label: 'Correlation ID',
            defaultValue: params.correlation_id ?? '',
          },
          {
            name: 'resource_type',
            label: 'Resource type',
            type: 'select',
            defaultValue: params.resource_type ?? '',
            options: [
              { value: '', label: 'All' },
              { value: 'affiliate_company', label: 'affiliate_company' },
              { value: 'campaign', label: 'campaign' },
              { value: 'landing_page', label: 'landing_page' },
              { value: 'affiliate_campaign', label: 'affiliate_campaign' },
              {
                value: 'campaign_parameter_profile',
                label: 'campaign_parameter_profile',
              },
              {
                value: 'campaign_parameter_mapping',
                label: 'campaign_parameter_mapping',
              },
              { value: 'lead', label: 'lead' },
              { value: 'rotator', label: 'rotator' },
              { value: 'invoice', label: 'invoice' },
              { value: 'whatsapp_settings', label: 'whatsapp_settings' },
              { value: 'system_settings', label: 'system_settings' },
            ],
          },
        ]}
      />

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
            caption="Audit events"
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
          <PaginationBar
            page={result.value.page}
            totalPages={result.value.totalPages}
            total={result.value.total}
            pageSize={result.value.pageSize}
            hrefForPage={tableHrefFactory('/audit-logs', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
