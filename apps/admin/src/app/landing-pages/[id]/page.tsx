import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminShell, ErrorState, PageHeader } from '@affluxa/ui';
import { isAssignableLandingPage } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listCampaigns } from '@/lib/campaigns/campaign-service';
import { getLandingPage } from '@/lib/landing-pages/landing-page-service';
import { LandingPageForm } from '@/components/landing-page-form';
import { updateLandingPageAction } from '../actions';

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
};

export default async function LandingPageDetailPage({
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
  const [pageResult, campaigns] = await Promise.all([
    getLandingPage(id),
    listCampaigns({ pageSize: '100' }),
  ]);

  if (!pageResult.ok) {
    return (
      <AdminShell>
        <PageHeader
          title="Landing page"
          actions={<Link href="/landing-pages">Back</Link>}
        />
        <ErrorState title="Landing page unavailable" detail={pageResult.error} />
      </AdminShell>
    );
  }

  const page = pageResult.value;

  return (
    <AdminShell>
      <PageHeader
        title={page.label}
        description={`Status: ${page.status} · Assignable: ${
          isAssignableLandingPage(page) ? 'yes' : 'no'
        }`}
        actions={<Link href="/landing-pages">Back to list</Link>}
      />
      {query.error ? (
        <ErrorState title="Action failed" detail={query.error} />
      ) : null}
      {query.saved ? <p role="status">Changes saved.</p> : null}
      {!campaigns.ok ? (
        <ErrorState title="Campaigns unavailable" detail={campaigns.error} />
      ) : (
        <LandingPageForm
          action={updateLandingPageAction}
          landingPage={page}
          campaigns={campaigns.value.items}
          submitLabel="Save changes"
        />
      )}
    </AdminShell>
  );
}
