import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminShell, ErrorState, PageHeader } from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { TrackingLinkForm } from '@/components/tracking-link-form';
import { createTrackingLinkAction } from '../actions';

type SearchParams = Promise<{ error?: string; saved?: string; click_id?: string }>;

export default async function NewTrackingLinkPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('leads.manage');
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
        title="Create tracking link"
        description="Generate a campaign/affiliate link with locked attribution and a click ID."
        actions={<Link href="/tracking-links">Back to tracking links</Link>}
      />
      {params.error ? (
        <ErrorState title="Could not generate link" detail={params.error} />
      ) : null}
      {params.saved ? (
        <p role="status">
          Link generated{params.click_id ? ` (${params.click_id})` : ''}.
        </p>
      ) : null}
      <TrackingLinkForm action={createTrackingLinkAction} />
    </AdminShell>
  );
}
