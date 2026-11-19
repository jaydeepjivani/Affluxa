import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminShell, ErrorState, PageHeader } from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { PostbackForm } from '@/components/postback-form';
import { createPostbackAction } from '../actions';

type SearchParams = Promise<{ error?: string }>;

export default async function NewPostbackPage({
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
        title="Add new postback"
        description="Configure an SSRF-safe affiliate postback URL, macros, and firing events."
        actions={<Link href="/postbacks">Back to postbacks</Link>}
      />
      {params.error ? (
        <ErrorState title="Could not save postback" detail={params.error} />
      ) : null}
      <PostbackForm action={createPostbackAction} />
    </AdminShell>
  );
}
