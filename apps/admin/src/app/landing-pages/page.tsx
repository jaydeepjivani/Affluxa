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
import { isAssignableLandingPage } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listLandingPages } from '@/lib/landing-pages/landing-page-service';

type SearchParams = Promise<{
  q?: string;
  status?: string;
  campaign_id?: string;
  assignable_only?: string;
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
            <option value="approved">Approved</option>
            <option value="disabled">Disabled</option>
            <option value="unhealthy">Unhealthy</option>
          </select>
        </label>
        <label style={{ alignSelf: 'end' }}>
          <input
            type="checkbox"
            name="assignable_only"
            value="1"
            defaultChecked={params.assignable_only === '1'}
          />{' '}
          Assignable only
        </label>
        <div style={{ alignSelf: 'end' }}>
          <Button type="submit">Filter</Button>
        </div>
      </form>

      {!result.ok ? (
        <ErrorState title="Unable to load landing pages" detail={result.error} />
      ) : result.value.length === 0 ? (
        <EmptyState
          title="No landing pages yet"
          detail="Create an approved https destination before rotator assignment."
        />
      ) : (
        <DataTable
          caption="Landing pages"
          headers={['Label', 'Status', 'Health', 'Assignable', 'Destination', '']}
        >
          {result.value.map((page) => (
            <tr key={page.id}>
              <td style={{ padding: '0.5rem' }}>{page.label}</td>
              <td style={{ padding: '0.5rem' }}>{page.status}</td>
              <td style={{ padding: '0.5rem' }}>{page.health_status}</td>
              <td style={{ padding: '0.5rem' }}>
                {isAssignableLandingPage(page) ? 'Yes' : 'No'}
              </td>
              <td style={{ padding: '0.5rem', maxWidth: '18rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {page.destination_url}
              </td>
              <td style={{ padding: '0.5rem' }}>
                <Link href={`/landing-pages/${page.id}`}>Open</Link>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </AdminShell>
  );
}
