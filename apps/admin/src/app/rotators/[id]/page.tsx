import Link from 'next/link';
import { redirect } from 'next/navigation';
import { businessDateForTimezone, isAssignableLandingPage, type RotatorAnalyticsSummary } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { getRotator, getRotatorAnalytics } from '@/lib/rotators/rotator-service';
import { listLandingPages } from '@/lib/landing-pages/landing-page-service';
import { loadAssignmentRefs, loadMissingCampaignRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { ROTATOR_STATUS_TONE, cap, localTime, percent, rotatorWarnings, timezoneOptions } from '@/lib/rotators/rotator-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { RotatorLinkCopy } from '@/components/rotator-link-copy';
import { RotatorForm } from '@/components/rotator-form';
import { RotatorControls } from '@/components/rotator-controls';
import { RotatorDestinations, type DestinationRow, type LandingOption } from '@/components/rotator-destinations';
import { RotatorRoutingPreview } from '@/components/rotator-routing-preview';
import {
  createDestinationAction,
  setRotatorStatusAction,
  updateDestinationAction,
  updateRotatorAction,
} from '../actions';
import ui from '../../clear-ui.module.css';
import styles from '../rotators.module.css';

type Params = Promise<{ id: string }>;
type Query = { error?: string; saved?: string };
type SearchParams = Promise<Query>;
type RotatorResult = Awaited<ReturnType<typeof getRotator>>;
type AnalyticsResult = Awaited<ReturnType<typeof getRotatorAnalytics>>;
type Ref = { id: string; name: string; status?: string };
type PageRef = { id: string; campaign_id: string; label: string; destination_url: string; assignable: boolean };
type Action = (formData: FormData) => Promise<void>;

/** Request time on the server (passed down so the screen stays pure). */
function requestTime(): string {
  return new Date().toISOString();
}

export default async function RotatorDetailPage({
  params,
  searchParams,
}: {
  params: Params;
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

  const { id } = await params;
  const query = await searchParams;
  const [result, locale] = await Promise.all([getRotator(id), loadAdminLocale()]);
  const user = { name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants };
  if (!result.ok) {
    return <RotatorDetailScreen user={user} brand={locale.brand} result={result} analytics={null} query={query} />;
  }

  const [analytics, refs, pages] = await Promise.all([
    getRotatorAnalytics(id),
    loadAssignmentRefs().catch(() => null),
    listLandingPages().catch(() => null),
  ]);
  const known = refs && refs.campaigns.ok ? refs.campaigns.value : [];
  const campaigns = await loadMissingCampaignRefs(known, result.value.campaign_ids);

  return (
    <RotatorDetailScreen
      user={user}
      brand={locale.brand}
      result={result}
      analytics={analytics}
      query={query}
      now={requestTime()}
      campaigns={campaigns.map(({ id: cid, name, status }) => ({ id: cid, name, status }))}
      landingPages={
        pages && pages.ok
          ? pages.value.map((page) => ({
              id: page.id,
              campaign_id: page.campaign_id,
              label: page.label,
              destination_url: page.destination_url,
              assignable: isAssignableLandingPage(page),
            }))
          : []
      }
      timezones={timezoneOptions()}
      actions={{
        update: updateRotatorAction,
        status: setRotatorStatusAction,
        createDestination: createDestinationAction,
        updateDestination: updateDestinationAction,
      }}
    />
  );
}

export function RotatorDetailScreen({
  user,
  brand,
  result,
  analytics,
  query,
  now = new Date(0).toISOString(),
  campaigns = [],
  landingPages = [],
  timezones = [],
  actions,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  result: RotatorResult;
  analytics: AnalyticsResult | null;
  query: Query;
  /** Server time (ISO). */
  now?: string;
  campaigns?: Ref[];
  landingPages?: PageRef[];
  timezones?: string[];
  actions?: { update: Action; status: Action; createDestination: Action; updateDestination: Action };
}) {
  const back = (
    <Link href="/rotators" className={ui.btn}>
      Back to list
    </Link>
  );

  if (!result.ok || !actions) {
    return (
      <ClearAdminShell brand={brand} activeHref="/rotators" user={user} crumbs={[{ label: 'Traffic' }, { label: 'Link Rotators', href: '/rotators' }]}>
        <div className={ui.page}>
          <div className={ui.errorBox} role="alert">
            <b>Rotator unavailable</b>
            <p>{result.ok ? 'Rotator unavailable.' : result.error}</p>
          </div>
          <div>{back}</div>
        </div>
      </ClearAdminShell>
    );
  }

  const rotator = result.value;
  const stats: RotatorAnalyticsSummary | null = analytics && analytics.ok ? analytics.value : null;
  const statsById = new Map((stats?.destinations ?? []).map((row) => [row.destination_id, row]));
  const pageById = new Map(landingPages.map((page) => [page.id, page]));
  const campaignById = new Map(campaigns.map((c) => [c.id, c]));
  const inScope = (page: PageRef) => !rotator.campaign_ids.length || rotator.campaign_ids.includes(page.campaign_id);
  const scoped = landingPages.filter(inScope);
  // All landing pages are offered (the server accepts any); the rotator's campaigns come first.
  const pageOptions: LandingOption[] = [...scoped, ...landingPages.filter((page) => !inScope(page))].map((page) => ({
    id: page.id,
    label: page.label,
    destination_url: page.destination_url,
    campaignName: campaignById.get(page.campaign_id)?.name,
    assignable: page.assignable,
    inScope: inScope(page),
  }));

  const rows: DestinationRow[] = rotator.destinations.map((dest) => ({
    id: dest.id,
    label: dest.label,
    short_code: dest.short_code ?? null,
    landing_page_id: dest.landing_page_id,
    landingPageLabel: pageById.get(dest.landing_page_id)?.label ?? null,
    destination_url: dest.destination_url,
    weight: dest.weight,
    daily_cap: dest.daily_cap,
    status: dest.status,
    is_fallback: dest.is_fallback,
    current_weight: dest.current_weight,
    sort_order: dest.sort_order,
    accepted: stats ? statsById.get(dest.id)?.accepted ?? 0 : null,
    actualShare: stats ? statsById.get(dest.id)?.actual_share ?? null : null,
  }));
  const accepted = stats ? new Map(rows.map((row) => [row.id, row.accepted ?? 0])) : null;
  const warnings = rotatorWarnings(rotator, rotator.destinations, accepted);
  let businessDate = stats?.business_date ?? null;
  if (!businessDate) {
    try {
      businessDate = businessDateForTimezone(now, rotator.timezone);
    } catch {
      businessDate = null;
    }
  }
  const local = localTime(now, rotator.timezone);
  const scopedCount = scoped.filter((page) => page.assignable).length;

  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/rotators"
      user={user}
      crumbs={[{ label: 'Traffic' }, { label: 'Link Rotators', href: '/rotators' }, { label: rotator.name }]}
    >
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <div className={ui.titleRow}>
              <h1 className={ui.title}>{rotator.name}</h1>
              <span className={`${ui.pill} ${ui.pillLg} ${ui[ROTATOR_STATUS_TONE[rotator.status] ?? 'tone-archived']}`}>{cap(rotator.status)}</span>
            </div>
            <p className={ui.lede}>
              Public link /r/{rotator.slug} · code {rotator.short_code ?? '—'} · {rotator.timezone}
            </p>
            <div className={styles.metaRow}>
              <RotatorLinkCopy slug={rotator.slug} label="Copy link" />
              {businessDate ? (
                <span>
                  Business date <b>{businessDate}</b>
                  {local ? ` · ${local} local` : ''}
                </span>
              ) : null}
            </div>
          </div>
          <div className={ui.headerActions}>
            <DeleteRecordButton resource="rotators" id={rotator.id} name={rotator.name} kind="rotator" redirectTo="/rotators" />
            {back}
          </div>
        </header>

        {query.error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Update failed</b>
            <span>{query.error}</span>
          </div>
        ) : null}
        {query.saved ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            Saved.
          </p>
        ) : null}

        {warnings.length ? (
          <div className={styles.warnings}>
            {warnings.map((warning) => (
              <p key={warning.title} className={warning.tone === 'bad' ? styles.bad : styles.warn}>
                <b>{warning.title}</b>
                <span>{warning.detail}</span>
              </p>
            ))}
          </div>
        ) : null}

        <RotatorDestinations
              rotatorId={rotator.id}
              destinations={rows}
              landingPages={pageOptions}
              createAction={actions.createDestination}
              updateAction={actions.updateDestination}
              error={query.error}
            />

        <div className={ui.split}>
          <div className={ui.col}>
            <section className={ui.card} aria-labelledby="ra-title">
              <div className={ui.cardHead}>
                <h2 className={ui.cardTitle} id="ra-title">
                  Analytics (today in rotator timezone)
                </h2>
                {businessDate ? <span className={ui.cardNote}>Business date {businessDate}</span> : null}
              </div>
              {!analytics || !analytics.ok ? (
                <div className={ui.errorBox} role="alert">
                  <b>Analytics unavailable</b>
                  <p>{analytics && !analytics.ok ? analytics.error : 'Analytics unavailable.'} Routing isn&apos;t affected.</p>
                </div>
              ) : (
                <>
                  <div className={ui.kpis}>
                    <div className={ui.kpi}>
                      <span>Clicks</span>
                      <b>{analytics.value.total_clicks}</b>
                      <small>{analytics.value.fallback_clicks} fallback</small>
                    </div>
                    <div className={ui.kpi}>
                      <span>Accepted</span>
                      <b>{analytics.value.total_accepted}</b>
                      <small>Count toward caps</small>
                    </div>
                    <div className={ui.kpi}>
                      <span>Sold</span>
                      <b>{analytics.value.total_sold}</b>
                      <small>Today</small>
                    </div>
                    <div className={ui.kpi}>
                      <span>Conversion</span>
                      <b>{analytics.value.conversion_rate == null ? 'n/a' : percent(analytics.value.conversion_rate, 1)}</b>
                      <small>Accepted / clicks</small>
                    </div>
                  </div>
                  {analytics.value.destinations.length ? (
                    <div className={styles.statsWrap}>
                      <table className={`${ui.table} ${styles.statsTable}`}>
                        <caption className="afx-visually-hidden">Destination analytics</caption>
                        <thead>
                          <tr>
                            <th scope="col">Destination</th>
                            <th scope="col">Clicks</th>
                            <th scope="col">Accepted</th>
                            <th scope="col">Sold</th>
                            <th scope="col">Share</th>
                            <th scope="col">Caps left</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analytics.value.destinations.map((row) => (
                            <tr key={row.destination_id}>
                              <td>
                                <span className={ui.ellipsis}>
                                  {row.label}
                                  {row.is_fallback ? ' (fallback)' : ''}
                                </span>
                              </td>
                              <td>{row.clicks}</td>
                              <td>{row.accepted}</td>
                              <td>{row.sold}</td>
                              <td>{row.actual_share == null ? '—' : percent(row.actual_share, 1)}</td>
                              <td>
                                <b>{row.caps_remaining == null ? '∞' : row.caps_remaining}</b>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </>
              )}
            </section>

            <RotatorRoutingPreview destinations={rows} rotatorStatus={rotator.status} capsKnown={Boolean(stats)} />
          </div>

          <div className={ui.col}>
            <section className={ui.card} aria-labelledby="rctl-title">
              <h2 className={ui.cardTitle} id="rctl-title">
                Controls
              </h2>
              <RotatorControls action={actions.status} rotatorId={rotator.id} rotatorName={rotator.name} slug={rotator.slug} current={rotator.status} />
              <p className={ui.note}>Only active rotators route clicks. Pausing keeps the configuration; caps keep counting per business day.</p>
            </section>

            <RotatorForm
              key={rotator.updated_at}
              mode="edit"
              action={actions.update}
              initial={{
                id: rotator.id,
                name: rotator.name,
                slug: rotator.slug,
                status: rotator.status,
                timezone: rotator.timezone,
                notes: rotator.notes,
                campaign_ids: rotator.campaign_ids,
              }}
              campaigns={campaigns}
              timezones={timezones}
            />

            <section className={ui.card} aria-label="Related">
              <div className={styles.related}>
                {rotator.campaign_ids.map((cid) => (
                  <Link key={cid} href={`/campaigns/${cid}`} className={styles.relatedLink}>
                    <span>
                      Campaign <b>{campaignById.get(cid)?.name ?? `${cid.slice(0, 8)}…`}</b>
                    </span>
                    <span aria-hidden="true">→</span>
                  </Link>
                ))}
                <Link href="/landing-pages" className={styles.relatedLink}>
                  <span>
                    Landing pages <b>{scopedCount} assignable</b>
                  </span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
              {rotator.notes ? <p className={styles.notes}>{rotator.notes}</p> : null}
            </section>
          </div>
        </div>
      </div>
    </ClearAdminShell>
  );
}
