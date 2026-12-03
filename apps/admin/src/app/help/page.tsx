import { redirect } from 'next/navigation';
import { AdminShell, Button } from '@affluxa/ui';
import { signOut } from '@/app/auth/actions';
import { HelpHubView } from '@/components/help-guides-view';
import { filterAdminNav } from '@/lib/auth/nav-access';
import { requireAdminSession } from '@/lib/auth/session';

export default async function HelpPage() {
  let profile;
  try {
    profile = await requireAdminSession();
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

  const userName = profile.display_name || profile.email || profile.id;

  return (
    <AdminShell
      activeHref="/help"
      navGroups={filterAdminNav(profile.permissions)}
      accountHref="/account"
      user={{ name: userName, detail: profile.role }}
      topbar="Help & Guides"
      topbarActions={
        <form action={signOut}>
          <Button type="submit" variant="ghost" size="sm">
            Sign out
          </Button>
        </form>
      }
    >
      <HelpHubView />
    </AdminShell>
  );
}
