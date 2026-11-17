import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminShell, ErrorState, PageHeader } from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { AffiliateForm } from '@/components/affiliate-form';
import { createAffiliateAction } from '../actions';

type SearchParams = Promise<{ error?: string }>;

export default async function NewAffiliatePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('affiliates.manage');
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
        title="New affiliate"
        description="Create an affiliate company record. Invite portal users after creation."
        actions={<Link href="/affiliates">Back to list</Link>}
      />
      {params.error ? (
        <ErrorState title="Could not create affiliate" detail={params.error} />
      ) : null}
      <AffiliateForm action={createAffiliateAction} submitLabel="Create affiliate" />
    </AdminShell>
  );
}
