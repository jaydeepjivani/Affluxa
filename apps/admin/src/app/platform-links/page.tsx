import { redirect } from 'next/navigation';
import { AdminShell, ErrorState, PageHeader } from '@affluxa/ui';
import { filterAdminNav } from '@/lib/auth/nav-access';
import { PlatformLinksView } from '@/components/platform-links-view';
import { requirePermission } from '@/lib/auth/authorize';
import {
  countByKind,
  filterPlatformLinks,
  isModuleId,
  listPlatformLinks,
  type PlatformLink,
  type PlatformModuleId,
} from '@/lib/platform-links/catalog';

type SearchParams = Promise<{ flag?: string; q?: string; module?: string }>;

export default async function PlatformLinksPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  let profile;
  try {
    profile = await requirePermission('admin.access');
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

  const params = await searchParams;
  const flag = params.flag === 'UI' || params.flag === 'API' ? params.flag : '';
  const moduleId: '' | PlatformModuleId = isModuleId(params.module) ? params.module : '';
  const query = params.q ?? '';

  let links: PlatformLink[] = [];
  let loadError: string | null = null;
  try {
    links = listPlatformLinks();
  } catch (error) {
    loadError = error instanceof Error ? error.message : 'Unable to read platform links.';
  }

  const filtered = filterPlatformLinks(links, { flag, q: query, module: moduleId });
  const counts = countByKind(links);

  return (
    <AdminShell navGroups={filterAdminNav(profile.grants)} accountHref="/account">
      <PageHeader
        title="Platform links"
        description="Every URL used inside AFFLUXA, grouped by product module. The flag marks a screen (UI) or a route handler (API). Bracket segments such as [id] are route parameters."
      />
      {loadError ? (
        <ErrorState title="Unable to list platform links" detail={loadError} />
      ) : (
        <PlatformLinksView
          links={filtered}
          flag={flag}
          query={query}
          moduleId={moduleId}
          uiCount={counts.ui}
          apiCount={counts.api}
        />
      )}
    </AdminShell>
  );
}
