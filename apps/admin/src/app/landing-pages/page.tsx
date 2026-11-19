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
import { isAssignableLandingPage } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listLandingPages } from '@/lib/landing-pages/landing-page-service';
import { paginateRows, tableHrefFactory } from '@/lib/table-query';

type SearchParams = Promise<{
  q?: string;
  status?: string;
  campaign_id?: string;
  assignable_only?: string;
  page?: string;
  pageSize?: string;
}>;

export default async function LandingPagesPage({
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
  const result = await listLandingPages({
    q: params.q,
    status: params.status,
    campaign_id: params.campaign_id,
    assignable_only: params.assignable_only === '1',
  });
  const page = result.ok
    ? paginateRows(result.value, { page: params.page, pageSize: params.pageSize })
    : null;
  const query = {
    q: params.q,
    status: params.status,
    campaign_id: params.campaign_id,
    assignable_only: params.assignable_only,
    pageSize: params.pageSize,
  };

  return (
    <AdminShell>
      <PageHeader
        title="Landing pages"
        description="Approve and monitor destination URLs bound to campaigns."
        actions={
          <Link href="/landing-pages/new">
            <Button type="button">New landing page</Button>
          </Link>
        }
      />

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="Label, URL, external ID"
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
              { value: 'approved', label: 'Approved' },
              { value: 'disabled', label: 'Disabled' },
              { value: 'unhealthy', label: 'Unhealthy' },
            ],
          },
          {
            name: 'campaign_id',
            label: 'Campaign ID',
            defaultValue: params.campaign_id ?? '',
            placeholder: 'UUID',
          },
        ]}
      >
        <label className="afx-table-toolbar-field" style={{ alignSelf: 'end' }}>
          <span className="afx-table-toolbar-label">&nbsp;</span>
          <span>
            <input
              type="checkbox"
              name="assignable_only"
              value="1"
              defaultChecked={params.assignable_only === '1'}
            />{' '}
            Assignable only
          </span>
        </label>
      </TableToolbar>

      {!result.ok ? (
        <ErrorState title="Unable to load landing pages" detail={result.error} />
      ) : !page || page.items.length === 0 ? (
        <EmptyState
          title="No landing pages yet"
          detail="Create an approved https destination before rotator assignment."
        />
      ) : (
        <>
          <DataTable
            caption="Landing pages"
            headers={['Label', 'Status', 'Health', 'Assignable', 'Destination', '']}
          >
            {page.items.map((landingPage) => (
              <tr key={landingPage.id}>
                <td style={{ padding: '0.5rem' }}>{landingPage.label}</td>
                <td style={{ padding: '0.5rem' }}>{landingPage.status}</td>
                <td style={{ padding: '0.5rem' }}>{landingPage.health_status}</td>
                <td style={{ padding: '0.5rem' }}>
                  {isAssignableLandingPage(landingPage) ? 'Yes' : 'No'}
                </td>
                <td
                  style={{
                    padding: '0.5rem',
                    maxWidth: '18rem',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {landingPage.destination_url}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  <Link href={`/landing-pages/${landingPage.id}`}>Open</Link>
                </td>
              </tr>
            ))}
          </DataTable>
          <PaginationBar
            page={page.page}
            totalPages={page.totalPages}
            total={page.total}
            pageSize={page.pageSize}
            hrefForPage={tableHrefFactory('/landing-pages', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
