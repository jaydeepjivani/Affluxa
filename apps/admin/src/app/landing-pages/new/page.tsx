import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminShell, EmptyState, ErrorState, PageHeader } from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { listCampaigns } from '@/lib/campaigns/campaign-service';
import { LandingPageForm } from '@/components/landing-page-form';
import { createLandingPageAction } from '../actions';

type SearchParams = Promise<{ error?: string }>;

export default async function NewLandingPagePage({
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
        title="New landing page"
        description="Register an https destination and associate it with a campaign."
        actions={<Link href="/landing-pages">Back to list</Link>}
      />
      {params.error ? (
        <ErrorState title="Could not create landing page" detail={params.error} />
      ) : null}
      {!campaigns.ok ? (
        <ErrorState title="Campaigns unavailable" detail={campaigns.error} />
      ) : campaigns.value.items.length === 0 ? (
        <EmptyState
          title="Create a campaign first"
          detail="Landing pages require a campaign association."
        />
      ) : (
        <LandingPageForm
          action={createLandingPageAction}
          campaigns={campaigns.value.items}
          submitLabel="Create landing page"
        />
      )}
    </AdminShell>
  );
}
