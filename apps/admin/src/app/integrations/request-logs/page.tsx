import Link from 'next/link';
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
import { listRequestLogs } from '@/lib/integration/admin-service';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';

type SearchParams = Promise<{
  q?: string;
  outcome?: string;
  page?: string;
  pageSize?: string;
}>;

export default async function IntegrationRequestLogsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('integrations.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const logs = await listRequestLogs({ q: params.q, limit: 200 });

  if (!logs.ok) {
    return (
      <AdminShell>
        <PageHeader
          title="Recent request logs"
          description="Inbound CI4 integration calls. Secrets and unnecessary PII are redacted."
          actions={<Link href="/integrations">Back to integrations</Link>}
        />
        <ErrorState title="Unable to load request logs" detail={logs.error} />
      </AdminShell>
    );
  }

  const filtered = logs.value.filter((row) => {
    if (params.outcome && row.outcome !== params.outcome) return false;
    return matchesQuery(row as unknown as Record<string, unknown>, params.q, [
      'request_id',
      'path',
      'outcome',
      'error_code',
      'method',
    ]);
  });
  const page = paginateRows(filtered, {
    page: params.page,
    pageSize: params.pageSize,
  });
  const query = {
    q: params.q,
    outcome: params.outcome,
    pageSize: params.pageSize,
  };

  return (
    <AdminShell>
      <PageHeader
        title="Recent request logs"
        description="Inbound CI4 integration calls. Secrets and unnecessary PII are redacted."
        actions={<Link href="/integrations">Back to integrations</Link>}
      />

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="Request ID, path, outcome"
        pageSize={page.pageSize}
        filters={[
          {
            name: 'outcome',
            label: 'Outcome',
            type: 'select',
            defaultValue: params.outcome ?? '',
            options: [
              { value: '', label: 'All' },
              { value: 'accepted', label: 'accepted' },
              { value: 'rejected', label: 'rejected' },
              { value: 'error', label: 'error' },
            ],
          },
        ]}
      />

      {page.items.length === 0 ? (
        <EmptyState
          title="No requests logged"
          detail="Inbound CI4 calls appear here."
        />
      ) : (
        <>
          <DataTable
            caption="Integration request logs"
            headers={['Received', 'Request ID', 'Path', 'Status', 'Outcome']}
          >
            {page.items.map((log) => (
              <tr key={log.id}>
                <td>{log.received_at}</td>
                <td>{log.request_id}</td>
                <td>{log.path}</td>
                <td>{log.status_code}</td>
                <td>{log.outcome}</td>
              </tr>
            ))}
          </DataTable>
          <PaginationBar
            page={page.page}
            totalPages={page.totalPages}
            total={page.total}
            pageSize={page.pageSize}
            hrefForPage={tableHrefFactory('/integrations/request-logs', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
