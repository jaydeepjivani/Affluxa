import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isAssignableLandingPage, roleHasPermission, type AppRole } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listCampaigns } from '@/lib/campaigns/campaign-service';
import { getLandingPage } from '@/lib/landing-pages/landing-page-service';
import { HEALTH_TONE, LANDING_STATUS_TONE } from '@/lib/landing-pages/landing-page-view';
import {
  formatAffiliateDate,
  formatAffiliateDateTime,
  loadAdminLocale,
  loadResourceActivity,
  type AffiliateActivity,
} from '@/lib/affiliates/affiliate-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { LandingPageForm } from '@/components/landing-page-form';
import { LandingQuickActions } from '@/components/landing-quick-actions';
import ui from '../../clear-ui.module.css';
import styles from '../landing-pages.module.css';
import { updateLandingPageAction } from '../actions';

type Query = { error?: string; saved?: string };

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
};

const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export default async function LandingPageDetailPage({
  params,
  searchParams,
}: PageProps) {
  let profile;
  try {
    profile = await requirePermission('campaigns.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const { id } = await params;
  const query = await searchParams;
  const [pageResult, campaigns, locale] = await Promise.all([
    getLandingPage(id),
    listCampaigns({ pageSize: '100' }),
    loadAdminLocale(),
  ]);
  let canAudit = false;
  try {
    canAudit = roleHasPermission(profile.role as AppRole, 'audit.read');
  } catch {
    canAudit = false;
  }
  const activity = pageResult.ok && canAudit ? await loadResourceActivity('landing_page', pageResult.value.id, locale.timezone) : null;

  return (
    <LandingPageDetailScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role }}
      brand={locale.brand}
      timezone={locale.timezone}
      query={query}
      pageResult={pageResult}
      campaigns={campaigns}
      activity={activity}
    />
  );
}

export function LandingPageDetailScreen({
  user,
  brand,
  timezone,
  query,
  pageResult,
  campaigns,
  activity,
}: {
  user: { name: string; detail?: string };
  brand: string;
  timezone: string;
  query: Query;
  pageResult: Awaited<ReturnType<typeof getLandingPage>>;
  campaigns: Awaited<ReturnType<typeof listCampaigns>>;
  activity: AffiliateActivity[] | null;
}) {
  const crumbs = [
    { label: 'Campaigns', href: '/campaigns' },
    { label: 'Landing pages', href: '/landing-pages' },
  ];

  if (!pageResult.ok) {
    return (
      <ClearAdminShell brand={brand} activeHref="/landing-pages" user={user} crumbs={[...crumbs, { label: 'Landing page' }]}>
        <div className={ui.page}>
          <Link href="/landing-pages" className={ui.back}>
            ← Back
          </Link>
          <h1 className={ui.title}>Landing page</h1>
          <div className={ui.errorBox} role="alert">
            <b>Landing page unavailable</b>
            <p>{pageResult.error}</p>
          </div>
        </div>
      </ClearAdminShell>
    );
  }

  const page = pageResult.value;
  const assignable = isAssignableLandingPage(page);
  const campaign = campaigns.ok ? campaigns.value.items.find((c) => c.id === page.campaign_id) : undefined;
  const banner = query.error
    ? { ok: false, title: 'Action failed', text: query.error }
    : query.saved
      ? { ok: true, title: 'Changes saved.', text: 'The change was written to the audit log.' }
      : null;

  return (
    <ClearAdminShell brand={brand} activeHref="/landing-pages" user={user} crumbs={[...crumbs, { label: page.label }]}>
      <div className={ui.page}>
        <Link href="/landing-pages" className={ui.back}>
          ← Back to list
        </Link>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <div className={ui.titleRow}>
              <h1 className={ui.title}>{page.label}</h1>
              <span className={`${ui.pill} ${ui.pillLg} ${ui[LANDING_STATUS_TONE[page.status] ?? 'tone-archived']}`}>{cap(page.status)}</span>
            </div>
            <p className={ui.meta}>
              <span>
                Status: {page.status} · Assignable: <b>{assignable ? 'yes' : 'no'}</b>
              </span>
              <span>{campaign?.name ?? `Campaign ${page.campaign_id.slice(0, 8)}…`}</span>
              <span>
                External ID <span className={ui.mono}>{page.external_landing_page_id ?? '—'}</span>
              </span>
              <span className={ui.mono}>{page.id.slice(0, 8)}</span>
            </p>
          </div>
        </header>

        {banner ? (
          <div className={`${ui.banner} ${banner.ok ? ui.bannerOk : ui.bannerBad}`} role={banner.ok ? 'status' : 'alert'}>
            <b>{banner.title}</b>
            <span>{banner.text}</span>
            <Link href={`/landing-pages/${page.id}`} className={ui.dismiss}>
              Dismiss
            </Link>
          </div>
        ) : null}

        {!campaigns.ok ? (
          <div className={ui.errorBox} role="alert">
            <b>Campaigns unavailable</b>
            <p>{campaigns.error}</p>
          </div>
        ) : (
          <LandingPageForm
            key={page.updated_at}
            action={updateLandingPageAction}
            landingPage={page}
            campaigns={campaigns.value.items}
            submitLabel="Save changes"
            footerNote={`Last change ${formatAffiliateDate(page.updated_at, timezone)}`}
            belowForm={
              activity ? (
                <section className={ui.card} aria-labelledby="lp-activity">
                  <div className={ui.cardHead}>
                    <h2 className={ui.cardTitle} id="lp-activity">
                      Recent activity
                    </h2>
                    <span className={ui.cardNote}>from audit log · {timezone}</span>
                  </div>
                  {activity.length ? (
                    <ul className={ui.list}>
                      {activity.map((entry) => (
                        <li key={entry.id} className={ui.activityRow}>
                          <span className={ui.muted}>{entry.when}</span>
                          <span className={ui.activityAction}>{entry.action}</span>
                          <span className={ui.ellipsis}>{entry.detail}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className={ui.note}>No recorded changes yet.</p>
                  )}
                </section>
              ) : null
            }
            sidebar={
              <>
                <section className={ui.card} aria-labelledby="lp-quick">
                  <h2 className={ui.cardTitle} id="lp-quick">
                    Quick actions
                  </h2>
                  <LandingQuickActions action={updateLandingPageAction} page={page} />
                  <p className={ui.note}>Quick actions save immediately with the saved details. Disabling removes the page from rotator assignment.</p>
                </section>
                <section className={ui.card} aria-labelledby="lp-check">
                  <div className={ui.cardHead}>
                    <h2 className={ui.cardTitle} id="lp-check">
                      Health check
                    </h2>
                    <span className={`${styles.health} ${ui[HEALTH_TONE[page.health_status] ?? 'tone-archived']}`}>
                      <span className={styles.dot} aria-hidden="true" />
                      {cap(page.health_status)}
                    </span>
                  </div>
                  <dl className={ui.kv}>
                    <dt>Last checked</dt>
                    <dd>{page.health_checked_at ? `${formatAffiliateDateTime(page.health_checked_at, timezone)} · ${timezone}` : 'Never'}</dd>
                    <dt>Notes</dt>
                    <dd>{page.health_notes || '—'}</dd>
                  </dl>
                </section>
                <section className={ui.card} aria-labelledby="lp-used">
                  <h2 className={ui.cardTitle} id="lp-used">
                    Used by
                  </h2>
                  <ul className={ui.list}>
                    <li className={styles.linkedRow}>
                      <span>
                        Campaign · <b>{campaign?.name ?? `${page.campaign_id.slice(0, 8)}…`}</b>
                      </span>
                      <Link className={ui.cardLink} href={`/campaigns/${page.campaign_id}`}>
                        Open →
                      </Link>
                    </li>
                    <li className={styles.linkedRow}>
                      <span>Link rotators</span>
                      <Link className={ui.cardLink} href="/rotators">
                        Rotators →
                      </Link>
                    </li>
                    <li className={styles.linkedRow}>
                      <span>Page-specific parameter mappings</span>
                      <Link className={ui.cardLink} href={`/campaign-parameters?campaign_id=${page.campaign_id}`}>
                        Parameters →
                      </Link>
                    </li>
                  </ul>
                </section>
              </>
            }
          />
        )}
      </div>
    </ClearAdminShell>
  );
}
