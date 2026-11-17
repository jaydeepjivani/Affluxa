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
import { listAuditLogs } from '@/lib/audit/audit-service';

type SearchParams = Promise<{
  q?: string;
  resource_type?: string;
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
  const result = await listAuditLogs({
    q: params.q,
    resource_type: params.resource_type,
    page: params.page,
  });

  return (
    <AdminShell>
      <PageHeader
        title="Audit logs"
        description="Sensitive affiliate/campaign/landing-page and assignment changes."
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
          </select>
        </label>
        <div style={{ alignSelf: 'end' }}>
          <Button type="submit">Filter</Button>
        </div>
      </form>

      {!result.ok ? (
        <ErrorState title="Unable to load audit logs" detail={result.error} />
      ) : result.value.items.length === 0 ? (
        <EmptyState title="No audit events" detail="Sensitive edits will appear here." />
      ) : (
        <>
          <DataTable
            caption={`Audit events (page ${result.value.page}/${result.value.totalPages})`}
            headers={['When', 'Action', 'Resource', 'Actor', 'Metadata']}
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
                href={`?page=${result.value.page - 1}&q=${encodeURIComponent(params.q ?? '')}&resource_type=${encodeURIComponent(params.resource_type ?? '')}`}
              >
                Previous
              </a>
            ) : null}
            {result.value.page < result.value.totalPages ? (
              <a
                href={`?page=${result.value.page + 1}&q=${encodeURIComponent(params.q ?? '')}&resource_type=${encodeURIComponent(params.resource_type ?? '')}`}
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
