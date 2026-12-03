import { notFound, redirect } from 'next/navigation';
import { AdminShell, Button } from '@affluxa/ui';
import { signOut } from '@/app/auth/actions';
import { HelpGuideView } from '@/components/help-guides-view';
import { filterAdminNav } from '@/lib/auth/nav-access';
import { requireAdminSession } from '@/lib/auth/session';
import { getGuide, listGuides } from '@/lib/help/guides';

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return listGuides().map((guide) => ({ slug: guide.slug }));
}

export default async function HelpGuidePage({ params }: { params: Params }) {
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

  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) notFound();

  const userName = profile.display_name || profile.email || profile.id;

  return (
    <AdminShell
      activeHref="/help"
      navGroups={filterAdminNav(profile.permissions)}
      accountHref="/account"
      user={{ name: userName, detail: profile.role }}
      topbar={`Help / ${guide.title}`}
      topbarActions={
        <form action={signOut}>
          <Button type="submit" variant="ghost" size="sm">
            Sign out
          </Button>
        </form>
      }
    >
      <HelpGuideView guide={guide} />
    </AdminShell>
  );
}
