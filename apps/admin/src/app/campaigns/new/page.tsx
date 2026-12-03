import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { CampaignForm } from '@/components/campaign-form';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import ui from '../../clear-ui.module.css';
import { listTrackingDomains } from '@/lib/tracking-domains/domain-service';
import { createCampaignAction } from '../actions';

type SearchParams = Promise<{ error?: string }>;

export default async function NewCampaignPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  let profile;
  try {
    profile = await requirePermission('campaigns.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const [params, locale, domains] = await Promise.all([
    searchParams,
    loadAdminLocale(),
    listTrackingDomains().catch(() => ({ ok: false as const, error: 'unavailable' })),
  ]);

  return (
    <NewCampaignScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      error={params.error}
      domains={domains.ok ? domains.value.filter((row) => row.status !== 'disabled').map((row) => ({ id: row.id, hostname: row.hostname, status: row.status })) : []}
    />
  );
}

export function NewCampaignScreen({ user, brand, error, domains = [] }: { user: { name: string; detail?: string; grants?: readonly string[] }; brand: string; error?: string; domains?: { id: string; hostname: string; status: string }[] }) {
  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/campaigns"
      user={user}
      crumbs={[{ label: 'Campaigns', href: '/campaigns' }, { label: 'New campaign' }]}
    >
      <div className={ui.page}>
        <Link href="/campaigns" className={ui.back}>
          ← Back to list
        </Link>
        <header className={ui.headerText}>
          <h1 className={ui.title}>New campaign</h1>
          <p className={ui.lede}>Define commercial configuration before assigning affiliates or landing pages.</p>
        </header>
        {error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Could not create campaign</b>
            <span>{error}</span>
          </div>
        ) : null}
        <CampaignForm action={createCampaignAction} submitLabel="Create campaign" cancelHref="/campaigns" showSummary domains={domains} />
      </div>
    </ClearAdminShell>
  );
}
