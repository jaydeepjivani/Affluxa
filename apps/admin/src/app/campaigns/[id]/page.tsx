import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  ErrorState,
  PageHeader,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { getCampaign } from '@/lib/campaigns/campaign-service';
import { CampaignForm } from '@/components/campaign-form';
import { ConfirmSubmitButton } from '@/components/confirm-submit-button';
import { setCampaignStatusAction, updateCampaignAction } from '../actions';

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
};

export default async function CampaignDetailPage({
  params,
  searchParams,
}: PageProps) {
  try {
    await requirePermission('campaigns.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const { id } = await params;
  const query = await searchParams;
  const result = await getCampaign(id);

  if (!result.ok) {
    return (
      <AdminShell>
        <PageHeader title="Campaign" actions={<Link href="/campaigns">Back</Link>} />
        <ErrorState title="Campaign unavailable" detail={result.error} />
      </AdminShell>
    );
  }

  const campaign = result.value;

  return (
    <AdminShell>
      <PageHeader
        title={campaign.name}
        description={`Status: ${campaign.status}`}
        actions={<Link href="/campaigns">Back to list</Link>}
      />

      {query.error ? (
        <ErrorState title="Action failed" detail={query.error} />
      ) : null}
      {query.saved ? <p role="status">Changes saved.</p> : null}

      <section style={{ marginBottom: '2rem' }}>
        <h2>Campaign configuration</h2>
        <CampaignForm
          action={updateCampaignAction}
          campaign={campaign}
          submitLabel="Save changes"
        />
      </section>

      <section>
        <h2>Lifecycle actions</h2>
        <form
          action={setCampaignStatusAction}
          style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}
        >
          <input type="hidden" name="id" value={campaign.id} />
          <Button type="submit" name="status" value="active">
            Activate
          </Button>
          <Button type="submit" name="status" value="paused">
            Pause
          </Button>
          <ConfirmSubmitButton
            name="status"
            value="archived"
            message="Archive this campaign? Archived is terminal."
          >
            Archive
          </ConfirmSubmitButton>
        </form>
        <p style={{ color: 'var(--affluxa-color-muted)' }}>
          Allowed transitions: draft→active/archived; active→paused/archived;
          paused→active/archived; archived is terminal.
        </p>
      </section>
    </AdminShell>
  );
}
