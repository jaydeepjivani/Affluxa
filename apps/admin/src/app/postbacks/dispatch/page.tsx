import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AdminShell,
  EmptyState,
  ErrorState,
  PageHeader,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { listPostbackConfigs } from '@/lib/postbacks/postback-service';
import { PostbackDispatchForm } from '@/components/postback-dispatch-form';
import { dispatchPostbackAction } from '../actions';

type SearchParams = Promise<{ error?: string; dispatched?: string; outcome?: string }>;

export default async function PostbackDispatchPage({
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
  const configs = await listPostbackConfigs();

  return (
    <AdminShell>
      <PageHeader
        title="Manual dispatch"
        description="Admin test dispatch against a configured postback. Attempts are logged with redacted URLs."
        actions={
          <>
            <Link href="/postbacks">Configured postbacks</Link>
            {' · '}
            <Link href="/postbacks/logs">Dispatch logs</Link>
          </>
        }
      />
      {params.error ? (
        <ErrorState title="Dispatch failed" detail={params.error} />
      ) : null}
      {params.dispatched ? (
        <p role="status">Dispatch recorded ({params.outcome}).</p>
      ) : null}
      {!configs.ok ? (
        <ErrorState title="Unable to load configs" detail={configs.error} />
      ) : configs.value.length === 0 ? (
        <EmptyState
          title="No postbacks configured"
          detail="Create a postback before running a manual dispatch."
          action={<Link href="/postbacks/new">Add new postback</Link>}
        />
      ) : (
        <PostbackDispatchForm action={dispatchPostbackAction} configs={configs.value} />
      )}
    </AdminShell>
  );
}
