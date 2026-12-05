import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { listCampaignsForActor } from '@/lib/campaigns/campaign-service';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { LandingPageForm } from '@/components/landing-page-form';
import ui from '../../clear-ui.module.css';
import { createLandingPageAction } from '../actions';

type SearchParams = Promise<{ error?: string }>;

export default async function NewLandingPagePage({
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

  const [params, campaigns, locale] = await Promise.all([searchParams, listCampaignsForActor({ pageSize: '100' }), loadAdminLocale()]);

  return (
    <NewLandingPageScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      error={params.error}
      campaigns={campaigns}
    />
  );
}

export function NewLandingPageScreen({
  user,
  brand,
  error,
  campaigns,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  error?: string;
  campaigns: Awaited<ReturnType<typeof listCampaignsForActor>>;
}) {
  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/landing-pages"
      user={user}
      crumbs={[{ label: 'Campaigns', href: '/campaigns' }, { label: 'Landing pages', href: '/landing-pages' }, { label: 'New' }]}
    >
      <div className={ui.page}>
        <Link href="/landing-pages" className={ui.back}>
          ← Back to list
        </Link>
        <header className={ui.headerText}>
          <h1 className={ui.title}>New landing page</h1>
          <p className={ui.lede}>Register an https destination and associate it with a campaign.</p>
        </header>
        {error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Could not create landing page</b>
            <span>{error}</span>
          </div>
        ) : null}
        {!campaigns.ok ? (
          <div className={ui.errorBox} role="alert">
            <b>Campaigns unavailable</b>
            <p>{campaigns.error}</p>
          </div>
        ) : campaigns.value.items.length === 0 ? (
          <div className={ui.empty}>
            <b>Create a campaign first</b>
            <p>Landing pages require a campaign association.</p>
            <Link href="/campaigns/new" className={ui.btnPrimary}>
              + New campaign
            </Link>
          </div>
        ) : (
          <LandingPageForm action={createLandingPageAction} campaigns={campaigns.value.items} submitLabel="Create landing page" cancelHref="/landing-pages" />
        )}
      </div>
    </ClearAdminShell>
  );
}
