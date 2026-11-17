import Link from 'next/link';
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
import { listCampaigns } from '@/lib/campaigns/campaign-service';

type SearchParams = Promise<{ q?: string; status?: string; page?: string }>;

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
  });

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
            placeholder="Name, vertical, external ID"
            style={{ display: 'block', marginTop: '0.25rem', minWidth: '16rem' }}
          />
        </label>
        <label>
          Status
          <select
            name="status"
            defaultValue={params.status ?? ''}
            style={{ display: 'block', marginTop: '0.25rem' }}
          >
            <option value="">All</option>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="archived">Archived</option>
          </select>
        </label>
        <div style={{ alignSelf: 'end' }}>
          <Button type="submit">Filter</Button>
        </div>
      </form>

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
            caption={`Campaigns (page ${result.value.page}/${result.value.totalPages})`}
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
          <nav aria-label="Pagination" style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
            {result.value.page > 1 ? (
              <a href={`?page=${result.value.page - 1}&q=${encodeURIComponent(params.q ?? '')}&status=${encodeURIComponent(params.status ?? '')}`}>
                Previous
              </a>
            ) : null}
            {result.value.page < result.value.totalPages ? (
              <a href={`?page=${result.value.page + 1}&q=${encodeURIComponent(params.q ?? '')}&status=${encodeURIComponent(params.status ?? '')}`}>
                Next
              </a>
            ) : null}
          </nav>
        </>
      )}
    </AdminShell>
  );
}
