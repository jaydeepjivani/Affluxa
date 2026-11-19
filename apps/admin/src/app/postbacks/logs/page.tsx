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
import { listPostbackLogs } from '@/lib/postbacks/postback-service';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';

type SearchParams = Promise<{
  q?: string;
  outcome?: string;
  page?: string;
  pageSize?: string;
}>;

export default async function PostbackLogsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('leads.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const logs = await listPostbackLogs({
    q: params.q,
    outcome: params.outcome,
  });

  const filtered = logs.ok
    ? logs.value.filter((row) =>
        matchesQuery(row as unknown as Record<string, unknown>, params.q, [
          'event_id',
          'external_lead_id',
          'request_url_redacted',
          'idempotency_key',
          'outcome',
        ]),
      )
    : [];
  const page = logs.ok
    ? paginateRows(filtered, { page: params.page, pageSize: params.pageSize })
    : null;
  const query = {
    q: params.q,
    outcome: params.outcome,
    pageSize: params.pageSize,
  };

  return (
    <AdminShell>
      <PageHeader
        title="Dispatch logs"
        description="Successful and failed postback attempts with redacted request URLs."
        actions={
          <>
            <Link href="/postbacks">Configured postbacks</Link>
            {' · '}
            <Link href="/postbacks/dispatch">Manual dispatch</Link>
          </>
        }
      />

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="Event id, lead id, URL"
        pageSize={page?.pageSize ?? 25}
        filters={[
          {
            name: 'outcome',
            label: 'Outcome',
            type: 'select',
            defaultValue: params.outcome ?? '',
            options: [
              { value: '', label: 'All' },
              { value: 'success', label: 'success' },
              { value: 'failed', label: 'failed' },
              { value: 'skipped', label: 'skipped' },
            ],
          },
        ]}
      />

      {!logs.ok ? (
        <ErrorState title="Unable to load logs" detail={logs.error} />
      ) : !page || page.items.length === 0 ? (
        <EmptyState
          title="No dispatch logs"
          detail="Successful and failed attempts appear here."
        />
      ) : (
        <>
          <DataTable
            caption="Postback logs"
            headers={[
              'Outcome',
              'Event',
              'Attempt',
              'Status',
              'Latency',
              'URL (redacted)',
              'Created',
            ]}
          >
            {page.items.map((row) => (
              <tr key={row.id}>
                <td>{row.outcome}</td>
                <td>{row.event_id}</td>
                <td>{row.attempt}</td>
                <td>{row.response_status ?? '—'}</td>
                <td>{row.latency_ms == null ? '—' : `${row.latency_ms}ms`}</td>
                <td style={{ wordBreak: 'break-all' }}>{row.request_url_redacted}</td>
                <td>{row.created_at}</td>
              </tr>
            ))}
          </DataTable>
          <PaginationBar
            page={page.page}
            totalPages={page.totalPages}
            total={page.total}
            pageSize={page.pageSize}
            hrefForPage={tableHrefFactory('/postbacks/logs', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
