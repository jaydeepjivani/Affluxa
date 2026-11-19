import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminShell, EmptyState, ErrorState, PageHeader } from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { listCampaigns } from '@/lib/campaigns/campaign-service';
import { CampaignParameterProfileForm } from '@/components/campaign-parameter-profile-form';
import { createProfileAction } from '../actions';

type SearchParams = Promise<{ campaign_id?: string; error?: string }>;

export default async function NewCampaignParameterProfilePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('campaigns.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const campaigns = await listCampaigns({ pageSize: '100' });

  return (
    <AdminShell>
      <PageHeader
        title="Add new profile"
        description="Create a tracking parameter and macro mapping profile for a campaign."
        actions={<Link href="/campaign-parameters">Back to profiles</Link>}
      />
      {params.error ? (
        <ErrorState title="Could not create profile" detail={params.error} />
      ) : null}
      {!campaigns.ok ? (
        <ErrorState title="Campaigns unavailable" detail={campaigns.error} />
      ) : campaigns.value.items.length === 0 ? (
        <EmptyState title="Create a campaign first" />
      ) : (
        <CampaignParameterProfileForm
          action={createProfileAction}
          campaigns={campaigns.value.items}
          defaultCampaignId={params.campaign_id ?? ''}
        />
      )}
    </AdminShell>
  );
}
