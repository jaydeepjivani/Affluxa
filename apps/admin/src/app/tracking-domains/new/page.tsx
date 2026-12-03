import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import ui from '../../clear-ui.module.css';
import { createTrackingDomainAction } from '../actions';

type SearchParams = Promise<{ error?: string }>;

export default async function NewTrackingDomainPage({ searchParams }: { searchParams: SearchParams }) {
  let profile;
  try {
    profile = await requirePermission('campaigns.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') redirect('/login');
    redirect('/login?error=forbidden');
  }
  const [params, locale] = await Promise.all([searchParams, loadAdminLocale()]);
  return (
    <ClearAdminShell
      brand={locale.brand}
      activeHref="/tracking-domains"
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      crumbs={[{ label: 'Tracking domains', href: '/tracking-domains' }, { label: 'New domain' }]}
    >
      <div className={ui.page}>
        <Link href="/tracking-domains" className={ui.back}>
          ← Back to list
        </Link>
        <header className={ui.headerText}>
          <h1 className={ui.title}>Add tracking domain</h1>
          <p className={ui.lede}>Use a subdomain you control, such as go.brand.com.</p>
        </header>
        {params.error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Could not add domain</b>
            <span>{params.error}</span>
          </div>
        ) : null}
        <form action={createTrackingDomainAction} className={ui.card}>
          <label className={ui.field} htmlFor="td-host">
            Hostname *
            <input id="td-host" name="hostname" required placeholder="go.brand.com" className={`${ui.input} ${ui.inputMono}`} />
          </label>
          <label className={ui.field} htmlFor="td-label">
            Label
            <input id="td-label" name="label" maxLength={200} placeholder="Brand tracker" className={ui.input} />
          </label>
          <label className={ui.field}>
            <input type="checkbox" name="is_default" /> Default domain
          </label>
          <button type="submit" className={ui.btnPrimary}>
            Save domain
          </button>
        </form>
      </div>
    </ClearAdminShell>
  );
}
