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
import { listAssignments } from '@/lib/affiliate-campaigns/assignment-service';
import { ConfirmSubmitButton } from '@/components/confirm-submit-button';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';
import { setAssignmentStatusAction } from './actions';

type SearchParams = Promise<{
  q?: string;
  status?: string;
  affiliate_id?: string;
  campaign_id?: string;
  page?: string;
  pageSize?: string;
  error?: string;
  saved?: string;
}>;

export default async function AssignmentsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('campaigns.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const result = await listAssignments({
    status: params.status,
    affiliate_id: params.affiliate_id,
    campaign_id: params.campaign_id,
  });
  const filtered = result.ok
    ? result.value.filter((row) =>
        matchesQuery(row as unknown as Record<string, unknown>, params.q, [
          'affiliate_id',
          'campaign_id',
          'status',
        ]),
      )
    : [];
  const page = result.ok
    ? paginateRows(filtered, { page: params.page, pageSize: params.pageSize })
    : null;
  const query = {
    q: params.q,
    status: params.status,
    affiliate_id: params.affiliate_id,
    campaign_id: params.campaign_id,
    pageSize: params.pageSize,
  };

  return (
    <AdminShell>
      <PageHeader
        title="Affiliate campaign assignments"
        description="Assign campaigns to affiliates and record payout overrides with an audit trail."
        actions={
          <Link href="/assignments/new">
            <Button type="button">New assignment</Button>
          </Link>
        }
      />
      {params.error ? (
        <ErrorState title="Action failed" detail={params.error} />
      ) : null}
      {params.saved ? <p role="status">Assignment saved.</p> : null}

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="Affiliate or campaign ID"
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
              { value: 'inactive', label: 'Inactive' },
            ],
          },
          {
            name: 'affiliate_id',
            label: 'Affiliate ID',
            defaultValue: params.affiliate_id ?? '',
            placeholder: 'UUID',
          },
          {
            name: 'campaign_id',
            label: 'Campaign ID',
            defaultValue: params.campaign_id ?? '',
            placeholder: 'UUID',
          },
        ]}
      />

      {!result.ok ? (
        <ErrorState title="Unable to load assignments" detail={result.error} />
      ) : !page || page.items.length === 0 ? (
        <EmptyState
          title="No assignments yet"
          detail="Assign an affiliate to an active campaign to enable links."
        />
      ) : (
        <>
          <DataTable
            caption="Assignments"
            headers={['Affiliate', 'Campaign', 'Status', 'Payout override', '']}
          >
            {page.items.map((row) => (
              <tr key={row.id}>
                <td style={{ padding: '0.5rem', fontFamily: 'monospace' }}>
                  {row.affiliate_id.slice(0, 8)}…
                </td>
                <td style={{ padding: '0.5rem', fontFamily: 'monospace' }}>
                  {row.campaign_id.slice(0, 8)}…
                </td>
                <td style={{ padding: '0.5rem' }}>{row.status}</td>
                <td style={{ padding: '0.5rem' }}>
                  {row.payout_amount == null
                    ? '—'
                    : `${row.payout_amount} ${row.payout_currency ?? ''}`.trim()}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  <form action={setAssignmentStatusAction}>
                    <input type="hidden" name="id" value={row.id} />
                    {row.status === 'active' ? (
                      <ConfirmSubmitButton
                        name="status"
                        value="inactive"
                        message="Unassign this affiliate from the campaign?"
                      >
                        Unassign
                      </ConfirmSubmitButton>
                    ) : (
                      <Button type="submit" name="status" value="active">
                        Activate
                      </Button>
                    )}
                  </form>
                </td>
              </tr>
            ))}
          </DataTable>
          <PaginationBar
            page={page.page}
            totalPages={page.totalPages}
            total={page.total}
            pageSize={page.pageSize}
            hrefForPage={tableHrefFactory('/assignments', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
