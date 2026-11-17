import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminShell, ErrorState, PageHeader } from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { CampaignForm } from '@/components/campaign-form';
import { createCampaignAction } from '../actions';

type SearchParams = Promise<{ error?: string }>;

export default async function NewCampaignPage({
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

  return (
    <AdminShell>
      <PageHeader
        title="New campaign"
        description="Define commercial configuration before assigning affiliates or landing pages."
        actions={<Link href="/campaigns">Back to list</Link>}
      />
      {params.error ? (
        <ErrorState title="Could not create campaign" detail={params.error} />
      ) : null}
      <CampaignForm action={createCampaignAction} submitLabel="Create campaign" />
    </AdminShell>
  );
}
