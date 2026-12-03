import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { loadAssignmentRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { PostbackForm } from '@/components/postback-form';
import { createPostbackAction } from '../actions';
import ui from '../../clear-ui.module.css';

type SearchParams = Promise<{ error?: string }>;
type Ref = { id: string; name: string; status?: string };

export default async function NewPostbackPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  let profile;
  try {
    profile = await requirePermission('leads.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const [refs, locale] = await Promise.all([loadAssignmentRefs().catch(() => null), loadAdminLocale()]);

  return (
    <NewPostbackScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      error={params.error}
      affiliates={refs ? refs.affiliates : []}
      campaigns={refs && refs.campaigns.ok ? refs.campaigns.value.map(({ id, name, status }) => ({ id, name, status })) : []}
      campaignsTruncated={Boolean(refs && refs.campaigns.ok && refs.campaigns.total > refs.campaigns.value.length)}
      action={createPostbackAction}
    />
  );
}

export function NewPostbackScreen({
  user,
  brand,
  error,
  affiliates,
  campaigns,
  campaignsTruncated = false,
  action,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  error?: string;
  affiliates: Ref[];
  campaigns: Ref[];
  campaignsTruncated?: boolean;
  action: (formData: FormData) => Promise<void>;
}) {
  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/postbacks"
      user={user}
      crumbs={[{ label: 'Traffic' }, { label: 'Postbacks', href: '/postbacks' }, { label: 'New' }]}
    >
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Add new postback</h1>
            <p className={ui.lede}>Configure an SSRF-safe affiliate postback URL, macros, and firing events.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/postbacks" className={ui.btn}>
              Back to postbacks
            </Link>
          </div>
        </header>
        {error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Could not save postback</b>
            <span>{error}</span>
          </div>
        ) : null}
        <PostbackForm action={action} affiliates={affiliates} campaigns={campaigns} campaignsTruncated={campaignsTruncated} />
      </div>
    </ClearAdminShell>
  );
}
