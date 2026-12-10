import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { firePartnerLinkPostback, runPartnerLinkTest } from './actions';
import { PartnerLinkTest } from './test-form';

export default async function PartnerLinkTestPage() {
  let profile;
  try {
    profile = await requirePermission('leads.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') redirect('/login');
    redirect('/login?error=forbidden');
  }
  const locale = await loadAdminLocale();
  return (
    <ClearAdminShell
      brand={locale.brand}
      activeHref="/tracking-links"
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      crumbs={[{ label: 'Traffic' }, { label: 'Tracking Links', href: '/tracking-links' }, { label: 'Test partner link' }]}
    >
      <PartnerLinkTest run={runPartnerLinkTest} fire={firePartnerLinkPostback} />
    </ClearAdminShell>
  );
}
