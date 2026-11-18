import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminShell, Button, ErrorState, PageHeader } from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { createRotatorAction } from '../actions';

type SearchParams = Promise<{ error?: string }>;

export default async function NewRotatorPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('rotators.manage');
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
        title="New rotator"
        description="Configure slug, timezone and lifecycle status before adding destinations."
        actions={<Link href="/rotators">Back to list</Link>}
      />
      {params.error ? (
        <ErrorState title="Could not create rotator" detail={params.error} />
      ) : null}
      <form
        action={createRotatorAction}
        style={{ display: 'grid', gap: '0.75rem', maxWidth: '36rem' }}
      >
        <label>
          Name
          <input name="name" required style={{ display: 'block', width: '100%' }} />
        </label>
        <label>
          Slug
          <input
            name="slug"
            placeholder="us-offers"
            style={{ display: 'block', width: '100%' }}
          />
        </label>
        <label>
          Status
          <select name="status" defaultValue="draft" style={{ display: 'block' }}>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="archived">Archived</option>
          </select>
        </label>
        <label>
          Timezone
          <input
            name="timezone"
            defaultValue="UTC"
            style={{ display: 'block', width: '100%' }}
          />
        </label>
        <label>
          Campaign IDs (comma-separated UUIDs)
          <input name="campaign_ids" style={{ display: 'block', width: '100%' }} />
        </label>
        <label>
          Notes
          <textarea name="notes" rows={3} style={{ display: 'block', width: '100%' }} />
        </label>
        <Button type="submit">Create rotator</Button>
      </form>
    </AdminShell>
  );
}
