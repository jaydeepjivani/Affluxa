import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  TextField,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { getAffiliate } from '@/lib/affiliates/affiliate-service';
import { AffiliateForm } from '@/components/affiliate-form';
import {
  inviteAffiliateAction,
  resetAffiliatePasswordAction,
  setAffiliateStatusAction,
  updateAffiliateAction,
} from '../actions';

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    error?: string;
    saved?: string;
    invited?: string;
    reset?: string;
  }>;
};

export default async function AffiliateDetailPage({
  params,
  searchParams,
}: PageProps) {
  try {
    await requirePermission('affiliates.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const { id } = await params;
  const query = await searchParams;
  const result = await getAffiliate(id);

  if (!result.ok) {
    return (
      <AdminShell>
        <PageHeader title="Affiliate" actions={<Link href="/affiliates">Back</Link>} />
        <ErrorState title="Affiliate unavailable" detail={result.error} />
      </AdminShell>
    );
  }

  const affiliate = result.value;

  return (
    <AdminShell>
      <PageHeader
        title={affiliate.name}
        description={`Status: ${affiliate.status}`}
        actions={<Link href="/affiliates">Back to list</Link>}
      />

      {query.error ? (
        <ErrorState title="Action failed" detail={query.error} />
      ) : null}
      {query.saved ? <p role="status">Changes saved.</p> : null}
      {query.invited ? <p role="status">Invitation sent.</p> : null}
      {query.reset ? <p role="status">Password reset email requested.</p> : null}

      <section style={{ marginBottom: '2rem' }}>
        <h2>Company details</h2>
        <AffiliateForm
          action={updateAffiliateAction}
          affiliate={affiliate}
          submitLabel="Save changes"
        />
      </section>

      <section style={{ marginBottom: '2rem' }}>
        <h2>Quick status</h2>
        <form
          action={setAffiliateStatusAction}
          style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}
        >
          <input type="hidden" name="id" value={affiliate.id} />
          <Button type="submit" name="status" value="active">
            Activate
          </Button>
          <Button type="submit" name="status" value="suspended">
            Suspend
          </Button>
          <Button type="submit" name="status" value="inactive">
            Deactivate
          </Button>
        </form>
        <p style={{ color: 'var(--affluxa-color-muted)' }}>
          Suspend/deactivate marks linked affiliate user profiles inactive.
          Activating the company does not automatically re-enable users.
        </p>
      </section>

      <section style={{ marginBottom: '2rem' }}>
        <h2>Portal users</h2>
        {(affiliate.users?.length ?? 0) === 0 ? (
          <EmptyState
            title="No users yet"
            detail="Invite an affiliate user to access the portal."
          />
        ) : (
          <DataTable
            caption="Affiliate users"
            headers={['Email', 'Display name', 'Active', '']}
          >
            {affiliate.users!.map((user) => (
              <tr key={user.id}>
                <td style={{ padding: '0.5rem' }}>{user.email ?? '—'}</td>
                <td style={{ padding: '0.5rem' }}>
                  {user.display_name ?? '—'}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  {user.is_active ? 'Yes' : 'No'}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  <form action={resetAffiliatePasswordAction}>
                    <input type="hidden" name="id" value={affiliate.id} />
                    <input type="hidden" name="user_id" value={user.id} />
                    <Button type="submit">Send password reset</Button>
                  </form>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>

      <section>
        <h2>Invite user</h2>
        <form
          action={inviteAffiliateAction}
          style={{ display: 'grid', gap: '0.75rem', maxWidth: '28rem' }}
        >
          <input type="hidden" name="id" value={affiliate.id} />
          <TextField label="Email" name="email" type="email" required />
          <TextField label="Display name" name="display_name" />
          <Button type="submit">Send invitation</Button>
        </form>
        <p style={{ color: 'var(--affluxa-color-muted)' }}>
          Invitations require the server-only service role key and Supabase Auth
          email delivery.
        </p>
      </section>
    </AdminShell>
  );
}
