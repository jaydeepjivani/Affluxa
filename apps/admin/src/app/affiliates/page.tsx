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
import { listAffiliates } from '@/lib/affiliates/affiliate-service';

type SearchParams = Promise<{ q?: string; status?: string }>;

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
            placeholder="Name, email, external ID"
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
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="inactive">Inactive</option>
          </select>
        </label>
        <div style={{ alignSelf: 'end' }}>
          <Button type="submit">Filter</Button>
        </div>
      </form>

      {!result.ok ? (
        <ErrorState title="Unable to load affiliates" detail={result.error} />
      ) : result.value.length === 0 ? (
        <EmptyState
          title="No affiliates yet"
          detail="Create an affiliate company to invite portal users."
        />
      ) : (
        <DataTable
          caption="Affiliate companies"
          headers={['Name', 'Email', 'Status', 'External ID', 'Users', '']}
        >
          {result.value.map((affiliate) => (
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
      )}
    </AdminShell>
  );
}
