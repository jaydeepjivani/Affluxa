import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  PaginationBar,
  TableToolbar,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { listPostbackConfigs } from '@/lib/postbacks/postback-service';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';

type SearchParams = Promise<{
  error?: string;
  saved?: string;
  q?: string;
  status?: string;
  page?: string;
  pageSize?: string;
}>;

export default async function PostbacksPage({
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
  const configs = await listPostbackConfigs();
  const filtered = configs.ok
    ? configs.value.filter((row) => {
        if (params.status && row.status !== params.status) return false;
        return matchesQuery(row as unknown as Record<string, unknown>, params.q, [
          'name',
          'affiliate_id',
          'status',
          'http_method',
          'url_template',
        ]);
      })
    : [];
  const page = configs.ok
    ? paginateRows(filtered, { page: params.page, pageSize: params.pageSize })
    : null;
  const query = {
    q: params.q,
    status: params.status,
    pageSize: params.pageSize,
  };

  return (
    <AdminShell>
      <PageHeader
        title="Configured postbacks"
        description="SSRF-safe postback URLs, macros, and firing events for affiliates."
        actions={
          <>
            <Link href="/postbacks/dispatch">Manual dispatch</Link>
            {' · '}
            <Link href="/postbacks/logs">Dispatch logs</Link>
            {' · '}
            <Link href="/postbacks/new">
              <Button type="button">Add new postback</Button>
            </Link>
          </>
        }
      />

      {params.error ? (
        <ErrorState title="Postback error" detail={params.error} />
      ) : null}
      {params.saved ? <p role="status">Postback configuration saved.</p> : null}

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="Name, affiliate, URL"
        pageSize={page?.pageSize ?? 25}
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

      {!configs.ok ? (
        <ErrorState title="Unable to load configs" detail={configs.error} />
      ) : !page || page.items.length === 0 ? (
        <EmptyState
          title="No postbacks"
          detail="Create a configuration to start dispatching."
          action={
            <Link href="/postbacks/new">
              <Button type="button">Add new postback</Button>
            </Link>
          }
        />
      ) : (
        <>
          <DataTable
            caption="Postback configs"
            headers={['Name', 'Affiliate', 'Events', 'Method', 'Secret', 'Status']}
          >
            {page.items.map((row) => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td>
                  <code>{row.affiliate_id.slice(0, 8)}…</code>
                </td>
                <td>{row.fire_on.join(', ')}</td>
                <td>{row.http_method}</td>
                <td>{row.has_secret ? 'yes' : 'no'}</td>
                <td>{row.status}</td>
              </tr>
            ))}
          </DataTable>
          <PaginationBar
            page={page.page}
            totalPages={page.totalPages}
            total={page.total}
            pageSize={page.pageSize}
            hrefForPage={tableHrefFactory('/postbacks', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
