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
import { listAssignments } from '@/lib/affiliate-campaigns/assignment-service';
import { ConfirmSubmitButton } from '@/components/confirm-submit-button';
import { setAssignmentStatusAction } from './actions';

type SearchParams = Promise<{
  status?: string;
  affiliate_id?: string;
  campaign_id?: string;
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
          Status
          <select
            name="status"
            defaultValue={params.status ?? ''}
            style={{ display: 'block', marginTop: '0.25rem' }}
          >
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </label>
        <div style={{ alignSelf: 'end' }}>
          <Button type="submit">Filter</Button>
        </div>
      </form>

      {!result.ok ? (
        <ErrorState title="Unable to load assignments" detail={result.error} />
      ) : result.value.length === 0 ? (
        <EmptyState
          title="No assignments yet"
          detail="Assign an affiliate to an active campaign to enable links."
        />
      ) : (
        <DataTable
          caption="Assignments"
          headers={['Affiliate', 'Campaign', 'Status', 'Payout override', '']}
        >
          {result.value.map((row) => (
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
      )}
    </AdminShell>
  );
}
