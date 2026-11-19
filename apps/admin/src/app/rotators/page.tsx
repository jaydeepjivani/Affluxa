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
import { listRotators } from '@/lib/rotators/rotator-service';
import { paginateRows, tableHrefFactory } from '@/lib/table-query';

type SearchParams = Promise<{
  q?: string;
  status?: string;
  page?: string;
  pageSize?: string;
}>;

export default async function RotatorsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('rotators.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const result = await listRotators({
    q: params.q,
    status: params.status,
  });
  const page = result.ok
    ? paginateRows(result.value, { page: params.page, pageSize: params.pageSize })
    : null;
  const query = {
    q: params.q,
    status: params.status,
    pageSize: params.pageSize,
  };

  return (
    <AdminShell>
      <PageHeader
        title="Link rotators"
        description="Weighted destination rotation with global accepted-lead caps and fallback."
        actions={
          <Link href="/rotators/new">
            <Button type="button">New rotator</Button>
          </Link>
        }
      />

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="Name or slug"
        pageSize={page?.pageSize ?? 25}
        filters={[
          {
            name: 'status',
            label: 'Status',
            type: 'select',
            defaultValue: params.status ?? '',
            options: [
              { value: '', label: 'All' },
              { value: 'draft', label: 'Draft' },
              { value: 'active', label: 'Active' },
              { value: 'paused', label: 'Paused' },
              { value: 'archived', label: 'Archived' },
            ],
          },
        ]}
      />

      {!result.ok ? (
        <ErrorState title="Unable to load rotators" detail={result.error} />
      ) : !page || page.items.length === 0 ? (
        <EmptyState
          title="No rotators yet"
          detail="Create a rotator, add weighted destinations, then share /r/{slug} links."
        />
      ) : (
        <>
          <DataTable
            caption="Link rotators"
            headers={['Name', 'Slug', 'Status', 'Timezone', '']}
          >
            {page.items.map((rotator) => (
              <tr key={rotator.id}>
                <td style={{ padding: '0.5rem' }}>{rotator.name}</td>
                <td style={{ padding: '0.5rem' }}>
                  <code>/r/{rotator.slug}</code>
                </td>
                <td style={{ padding: '0.5rem' }}>{rotator.status}</td>
                <td style={{ padding: '0.5rem' }}>{rotator.timezone}</td>
                <td style={{ padding: '0.5rem' }}>
                  <Link href={`/rotators/${rotator.id}`}>Open</Link>
                </td>
              </tr>
            ))}
          </DataTable>
          <PaginationBar
            page={page.page}
            totalPages={page.totalPages}
            total={page.total}
            pageSize={page.pageSize}
            hrefForPage={tableHrefFactory('/rotators', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
