import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  DataTable,
  EmptyState,
  PageHeader,
  PaginationBar,
  TableToolbar,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { listIntegrations } from '@/lib/integration/admin-service';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';

type SearchParams = Promise<{
  q?: string;
  status?: string;
  page?: string;
  pageSize?: string;
}>;

export default async function IntegrationsPage({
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
  const integrations = await listIntegrations();
  const rows = integrations.ok ? integrations.value : [];
  const filtered = rows.filter((row) => {
    if (params.status && row.status !== params.status) return false;
    return matchesQuery(row as unknown as Record<string, unknown>, params.q, [
      'name',
      'slug',
      'status',
    ]);
  });
  const page = paginateRows(filtered, {
    page: params.page,
    pageSize: params.pageSize,
  });
  const query = {
    q: params.q,
    status: params.status,
    pageSize: params.pageSize,
  };

  return (
    <AdminShell>
      <PageHeader
        title="Integrations"
        description="CI4 lead ingestion credentials and mappings."
        actions={
          <>
            <Link href="/integrations/webhook">CI4 webhook API</Link>
            {' · '}
            <Link href="/integrations/request-logs">Recent request logs</Link>
            {' · '}
            <Link href="/integrations/new">
              <Button type="button">New integration</Button>
            </Link>
          </>
        }
      />

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="Name or slug"
        pageSize={page.pageSize}
        filters={[
          {
            name: 'status',
            label: 'Status',
            type: 'select',
            defaultValue: params.status ?? '',
            options: [
              { value: '', label: 'All' },
              { value: 'active', label: 'active' },
              { value: 'disabled', label: 'disabled' },
            ],
          },
        ]}
      />

      {page.items.length === 0 ? (
        <EmptyState
          title="No integrations yet"
          detail="Create a CI4 integration, issue an HMAC key once, then configure field mappings."
          action={
            <Link href="/integrations/new">
              <Button type="button">New integration</Button>
            </Link>
          }
        />
      ) : (
        <>
          <DataTable
            caption="Integrations"
            headers={['Name', 'Slug', 'Status', 'Rate / min', '']}
          >
            {page.items.map((row) => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td>{row.slug}</td>
                <td>{row.status}</td>
                <td>{row.rate_limit_per_minute}</td>
                <td>
                  <Link href={`/integrations/${row.id}`}>Manage</Link>
                </td>
              </tr>
            ))}
          </DataTable>
          <PaginationBar
            page={page.page}
            totalPages={page.totalPages}
            total={page.total}
            pageSize={page.pageSize}
            hrefForPage={tableHrefFactory('/integrations', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
