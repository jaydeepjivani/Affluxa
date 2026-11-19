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
import { listCampaigns } from '@/lib/campaigns/campaign-service';
import { tableHrefFactory } from '@/lib/table-query';

type SearchParams = Promise<{
  q?: string;
  status?: string;
  page?: string;
  pageSize?: string;
}>;

export default async function CampaignsPage({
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
  const result = await listCampaigns({
    q: params.q,
    status: params.status,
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
        title="Campaigns"
        description="Manage campaign lifecycle, payouts, regions and availability caps."
        actions={
          <Link href="/campaigns/new">
            <Button type="button">New campaign</Button>
          </Link>
        }
      />

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="Name, vertical, external ID"
        pageSize={result.ok ? result.value.pageSize : 25}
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
        <ErrorState title="Unable to load campaigns" detail={result.error} />
      ) : result.value.items.length === 0 ? (
        <EmptyState
          title="No campaigns yet"
          detail="Create a campaign to configure payouts and availability."
        />
      ) : (
        <>
          <DataTable
            caption="Campaigns"
            headers={['Name', 'Vertical', 'Status', 'Payout', 'Regions', '']}
          >
            {result.value.items.map((campaign) => (
              <tr key={campaign.id}>
                <td style={{ padding: '0.5rem' }}>{campaign.name}</td>
                <td style={{ padding: '0.5rem' }}>{campaign.vertical ?? '—'}</td>
                <td style={{ padding: '0.5rem' }}>{campaign.status}</td>
                <td style={{ padding: '0.5rem' }}>
                  {campaign.payout_amount == null
                    ? '—'
                    : `${campaign.payout_amount} ${campaign.payout_currency} (${campaign.payout_model})`}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  {campaign.allowed_regions.length
                    ? campaign.allowed_regions.join(', ')
                    : 'All'}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  <Link href={`/campaigns/${campaign.id}`}>Open</Link>
                </td>
              </tr>
            ))}
          </DataTable>
          <PaginationBar
            page={result.value.page}
            totalPages={result.value.totalPages}
            total={result.value.total}
            pageSize={result.value.pageSize}
            hrefForPage={tableHrefFactory('/campaigns', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
