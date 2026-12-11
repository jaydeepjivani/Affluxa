import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { issueLinkTestToken } from '@/lib/link-test/link-test-token';
import { linkTestTrackingHosts } from '@/lib/link-test/test-hosts';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { firePartnerLinkPostback, runPartnerLinkTest } from './actions';
import { PartnerLinkTest } from './test-form';

async function adminOrigin(): Promise<string> {
  const headerStore = await headers();
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host');
  if (!host) return process.env.NEXT_PUBLIC_APP_URL ?? '';
  const proto = (headerStore.get('x-forwarded-proto') ?? 'https').split(',')[0]?.trim() || 'https';
  return `${proto}://${host}`;
}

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
  const hosts = await linkTestTrackingHosts();
  const token = issueLinkTestToken(await adminOrigin());
  return (
    <ClearAdminShell
      brand={locale.brand}
      activeHref="/tracking-links/test"
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      crumbs={[{ label: 'Traffic' }, { label: 'Test partner link' }]}
    >
      <PartnerLinkTest hosts={hosts} token={token} run={runPartnerLinkTest} fire={firePartnerLinkPostback} />
    </ClearAdminShell>
  );
}
