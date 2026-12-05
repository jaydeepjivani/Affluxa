import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { listCampaignsForActor } from '@/lib/campaigns/campaign-service';
import { listProfiles } from '@/lib/campaign-parameters/parameter-service';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { CampaignParameterProfileForm } from '@/components/campaign-parameter-profile-form';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import ui from '../../clear-ui.module.css';
import { createProfileAction } from '../actions';

type Params = { campaign_id?: string; error?: string };
type SearchParams = Promise<Params>;
type CampaignsResult = Awaited<ReturnType<typeof listCampaignsForActor>>;
type ExistingProfile = { id: string; campaign_id: string; name: string; status: string };

export default async function NewCampaignParameterProfilePage({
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

  const params = await searchParams;
  const [campaigns, profiles, locale] = await Promise.all([
    listCampaignsForActor({ pageSize: '100' }),
    // Every profile, for the copy list and the campaign's existing-profile list.
    listProfiles().catch(() => null),
    loadAdminLocale(),
  ]);

  return (
    <NewProfileScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      params={params}
      campaigns={campaigns}
      existingProfiles={
        profiles && profiles.ok
          ? profiles.value
              .filter((row) => campaigns.ok && campaigns.value.items.some((campaign) => campaign.id === row.campaign_id))
              .map(({ id, campaign_id, name, status }) => ({ id, campaign_id, name, status }))
          : []
      }
    />
  );
}

export function NewProfileScreen({
  user,
  brand,
  params,
  campaigns,
  existingProfiles,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  params: Params;
  campaigns: CampaignsResult;
  existingProfiles: ExistingProfile[];
}) {
  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/campaign-parameters"
      user={user}
      crumbs={[
        { label: 'Campaigns', href: '/campaigns' },
        { label: 'Campaign parameters', href: '/campaign-parameters' },
        { label: 'Add new profile' },
      ]}
    >
      <div className={ui.page}>
        <Link href="/campaign-parameters" className={ui.back}>
          ← Back to profiles
        </Link>
        <header className={ui.headerText}>
          <h1 className={ui.title}>Add new profile</h1>
          <p className={ui.lede}>Create a tracking parameter and macro mapping profile for a campaign.</p>
        </header>
        {params.error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Could not create profile</b>
            <span>{params.error}</span>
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
            <p>Every parameter profile belongs to a campaign.</p>
            <Link href="/campaigns/new" className={ui.btnPrimary}>
              + New campaign
            </Link>
          </div>
        ) : (
          <CampaignParameterProfileForm
            action={createProfileAction}
            campaigns={campaigns.value.items.map(({ id, name, status }) => ({ id, name, status }))}
            defaultCampaignId={params.campaign_id ?? ''}
            existingProfiles={existingProfiles}
          />
        )}
      </div>
    </ClearAdminShell>
  );
}
