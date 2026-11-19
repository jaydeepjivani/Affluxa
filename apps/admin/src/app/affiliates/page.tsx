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
import { listAffiliates } from '@/lib/affiliates/affiliate-service';
import { paginateRows, tableHrefFactory } from '@/lib/table-query';

type SearchParams = Promise<{
  q?: string;
  status?: string;
  page?: string;
  pageSize?: string;
}>;

export default async function AffiliatesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('affiliates.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const result = await listAffiliates({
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
        title="Affiliates"
        description="Create, edit, activate and suspend affiliate organizations."
        actions={
          <Link href="/affiliates/new">
            <Button type="button">New affiliate</Button>
          </Link>
        }
      />

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="Name, email, external ID"
        pageSize={page?.pageSize ?? 25}
        filters={[
          {
            name: 'status',
            label: 'Status',
            type: 'select',
            defaultValue: params.status ?? '',
            options: [
              { value: '', label: 'All' },
              { value: 'active', label: 'Active' },
              { value: 'suspended', label: 'Suspended' },
              { value: 'inactive', label: 'Inactive' },
            ],
          },
        ]}
      />

      {!result.ok ? (
        <ErrorState title="Unable to load affiliates" detail={result.error} />
      ) : !page || page.items.length === 0 ? (
        <EmptyState
          title="No affiliates yet"
          detail="Create an affiliate company to invite portal users."
        />
      ) : (
        <>
          <DataTable
            caption="Affiliate companies"
            headers={['Name', 'Email', 'Status', 'External ID', 'Users', '']}
          >
            {page.items.map((affiliate) => (
              <tr key={affiliate.id}>
                <td style={{ padding: '0.5rem' }}>{affiliate.name}</td>
                <td style={{ padding: '0.5rem' }}>
                  {affiliate.company_email ?? '—'}
                </td>
                <td style={{ padding: '0.5rem' }}>{affiliate.status}</td>
                <td style={{ padding: '0.5rem' }}>
                  {affiliate.external_affiliate_id ?? '—'}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  {affiliate.users?.length ?? 0}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  <Link href={`/affiliates/${affiliate.id}`}>Open</Link>
                </td>
              </tr>
            ))}
          </DataTable>
          <PaginationBar
            page={page.page}
            totalPages={page.totalPages}
            total={page.total}
            pageSize={page.pageSize}
            hrefForPage={tableHrefFactory('/affiliates', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
