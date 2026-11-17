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
import { listRotators } from '@/lib/rotators/rotator-service';

type SearchParams = Promise<{ q?: string; status?: string }>;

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
        <ErrorState title="Unable to load rotators" detail={result.error} />
      ) : result.value.length === 0 ? (
        <EmptyState
          title="No rotators yet"
          detail="Create a rotator, add weighted destinations, then share /r/{slug} links."
        />
      ) : (
        <DataTable
          caption="Link rotators"
          headers={['Name', 'Slug', 'Status', 'Timezone', '']}
        >
          {result.value.map((rotator) => (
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
      )}
    </AdminShell>
  );
}
