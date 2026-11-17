import { redirect } from 'next/navigation';
import { AdminShell, EmptyState, PageHeader } from '@affluxa/ui';
import { signOut } from '@/app/auth/actions';
import { requireAdminSession } from '@/lib/auth/session';

export default async function DashboardPage() {
  try {
    const profile = await requireAdminSession();
    return (
      <AdminShell>
        <PageHeader
          title="Dashboard"
          description={`Signed in as ${profile.display_name || profile.email || profile.id} (${profile.role}).`}
          actions={
            <form action={signOut}>
              <button type="submit">Sign out</button>
            </form>
          }
        />
        <EmptyState
          title="Foundation ready"
          detail="Metrics and operational widgets arrive in later modules."
        />
      </AdminShell>
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    if (message === 'FORBIDDEN' || message === 'INACTIVE') {
      redirect('/login?error=forbidden');
    }
    throw error;
  }
}
