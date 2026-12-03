import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { loadAssignmentRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { timezoneOptions } from '@/lib/rotators/rotator-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { RotatorForm } from '@/components/rotator-form';
import { createRotatorAction } from '../actions';
import ui from '../../clear-ui.module.css';

type SearchParams = Promise<{ error?: string }>;
type Ref = { id: string; name: string; status?: string };

export default async function NewRotatorPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  let profile;
  try {
    profile = await requirePermission('rotators.manage');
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
    <NewRotatorScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      error={params.error}
      campaigns={refs && refs.campaigns.ok ? refs.campaigns.value.map(({ id, name, status }) => ({ id, name, status })) : []}
      timezones={timezoneOptions()}
      action={createRotatorAction}
    />
  );
}

export function NewRotatorScreen({
  user,
  brand,
  error,
  campaigns,
  timezones,
  action,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  error?: string;
  campaigns: Ref[];
  timezones: string[];
  action: (formData: FormData) => Promise<void>;
}) {
  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/rotators"
      user={user}
      crumbs={[{ label: 'Traffic' }, { label: 'Link Rotators', href: '/rotators' }, { label: 'New rotator' }]}
    >
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>New rotator</h1>
            <p className={ui.lede}>Configure slug, timezone and lifecycle status before adding destinations.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/rotators" className={ui.btn}>
              Back to list
            </Link>
          </div>
        </header>
        {error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Could not create rotator</b>
            <span>{error}</span>
          </div>
        ) : null}
        <RotatorForm mode="create" action={action} campaigns={campaigns} timezones={timezones} />
      </div>
    </ClearAdminShell>
  );
}
