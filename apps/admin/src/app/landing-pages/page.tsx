import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import { LANDING_PAGE_STATUSES, isAssignableLandingPage, type LandingPageRecord } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listLandingPages } from '@/lib/landing-pages/landing-page-service';
import { HEALTH_TONE, LANDING_STATUS_TONE, assignabilityReason, hostAndPath } from '@/lib/landing-pages/landing-page-view';
import { listCampaignsForActor } from '@/lib/campaigns/campaign-service';
import { loadMissingCampaignRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import type { CampaignRef } from '@/lib/affiliate-campaigns/assignment-view';
import { formatAffiliateDate, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { paginateRows, tableHrefFactory } from '@/lib/table-query';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import ui from '../clear-ui.module.css';
import styles from './landing-pages.module.css';

type Params = {
  q?: string;
  status?: string;
  campaign_id?: string;
  assignable_only?: string;
  page?: string;
  pageSize?: string;
};

type SearchParams = Promise<Params>;
type ListResult = Awaited<ReturnType<typeof listLandingPages>>;

const PAGE_SIZES = [10, 25, 50, 100];
const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export default async function LandingPagesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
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

  const params = await searchParams;
  const narrowed = Boolean(params.status);
  const [result, unfiltered, campaignList, locale] = await Promise.all([
    listLandingPages({
      q: params.q,
      status: params.status,
      campaign_id: params.campaign_id,
      assignable_only: params.assignable_only === '1',
    }),
    // Same filters minus status: feeds the tab counts (which keep "Assignable only") and summary cards.
    narrowed
      ? listLandingPages({ q: params.q, campaign_id: params.campaign_id, assignable_only: params.assignable_only === '1' })
      : Promise.resolve(null),
    listCampaignsForActor({ pageSize: '100' }).catch(() => null),
    loadAdminLocale(),
  ]);
  const known: CampaignRef[] =
    campaignList && campaignList.ok
      ? campaignList.value.items.map(({ id, name, status, payout_amount, payout_currency, payout_model }) => ({
          id,
          name,
          status,
          payout_amount,
          payout_currency,
          payout_model,
        }))
      : [];
  const ids = [...(result.ok ? result.value : []), ...(unfiltered?.ok ? unfiltered.value : [])].map((row) => row.campaign_id);
  const campaigns = await loadMissingCampaignRefs(known, ids);

  return (
    <LandingPagesListScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      params={params}
      result={result}
      unfiltered={unfiltered}
      campaigns={campaigns.map(({ id, name, status }) => ({ id, name, status }))}
    />
  );
}

export function LandingPagesListScreen({
  user,
  brand,
  timezone,
  params,
  result,
  unfiltered,
  campaigns,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  params: Params;
  result: ListResult;
  unfiltered: ListResult | null;
  campaigns: Array<{ id: string; name: string; status: string }>;
}) {
  const page = result.ok ? paginateRows(result.value, { page: params.page, pageSize: params.pageSize }) : null;
  const query = {
    q: params.q,
    status: params.status,
    campaign_id: params.campaign_id,
    assignable_only: params.assignable_only,
    pageSize: params.pageSize,
  };
  const countSource = unfiltered ?? result;
  const all: LandingPageRecord[] = countSource.ok ? countSource.value : [];
  const counts: Record<string, number> = { '': all.length };
  for (const status of LANDING_PAGE_STATUSES) counts[status] = all.filter((row) => row.status === status).length;
  const assignable = all.filter((row) => isAssignableLandingPage(row)).length;
  const issues = all.filter((row) => row.health_status === 'down' || row.health_status === 'degraded' || row.status === 'unhealthy');
  const campaignById = new Map(campaigns.map((campaign) => [campaign.id, campaign]));
  const hasFilters = Boolean(params.q?.trim() || params.status || params.campaign_id || params.assignable_only === '1');
  const validStatus = (LANDING_PAGE_STATUSES as readonly string[]).includes(params.status ?? '') ? params.status : undefined;
  const pageSize = page?.pageSize ?? 25;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);
  const campaignOptions =
    params.campaign_id && !campaignById.has(params.campaign_id)
      ? [{ id: params.campaign_id, name: `${params.campaign_id.slice(0, 8)}…`, status: '' }, ...campaigns]
      : campaigns;

  return (
    <ClearAdminShell brand={brand} activeHref="/landing-pages" user={user} crumbs={[{ label: 'Campaigns', href: '/campaigns' }, { label: 'Landing pages' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Landing pages</h1>
            <p className={ui.lede}>Approve and monitor destination URLs bound to campaigns.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/landing-pages/new" className={ui.btnPrimary}>
              + New landing page
            </Link>
          </div>
        </header>

        {countSource.ok ? (
          <div className={ui.kpis}>
            <div className={ui.kpi}>
              <span>Assignable</span>
              <b>{assignable}</b>
              <small>of {all.length} pages · in rotation</small>
            </div>
            <div className={ui.kpi}>
              <span>Awaiting approval</span>
              <b>{counts.draft}</b>
              <small>draft pages</small>
            </div>
            <div className={ui.kpi}>
              <span>Health issues</span>
              <b>{issues.length}</b>
              <small className={ui.ellipsis}>{issues.length ? issues.map((row) => row.label).join(', ') : 'all healthy or unchecked'}</small>
            </div>
            <div className={ui.kpi}>
              <span>Disabled</span>
              <b>{counts.disabled}</b>
              <small>kept for history</small>
            </div>
          </div>
        ) : null}

        <section className={ui.card} aria-label="Landing pages">
          <nav className={ui.tabs} aria-label="Filter by status">
            {[{ value: '', label: 'All' }, ...LANDING_PAGE_STATUSES.map((s) => ({ value: s, label: cap(s) }))].map((tab) => (
              <Link
                key={tab.value || 'all'}
                className={ui.tab}
                href={buildTableHref(
                  '/landing-pages',
                  { q: params.q, campaign_id: params.campaign_id, assignable_only: params.assignable_only, pageSize: params.pageSize },
                  { status: tab.value || undefined },
                )}
                aria-current={(params.status ?? '') === tab.value ? 'page' : undefined}
              >
                {tab.label}
                {countSource.ok ? <span className={ui.tabCount}>{counts[tab.value] ?? 0}</span> : null}
              </Link>
            ))}
          </nav>
          <form method="get" role="search" className={styles.filterRow}>
            {validStatus ? <input type="hidden" name="status" value={validStatus} /> : null}
            <label className={styles.selectBox}>
              <span>Search</span>
              <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Label, URL, external ID" />
            </label>
            <label className={styles.selectBox}>
              <span>Campaign</span>
              <SearchSelect name="campaign_id" defaultValue={params.campaign_id ?? ''}>
                <option value="">All campaigns</option>
                {campaignOptions.map((campaign) => (
                  <option key={campaign.id} value={campaign.id}>
                    {campaign.name}
                  </option>
                ))}
              </SearchSelect>
            </label>
            <label className={styles.toggle}>
              <input type="checkbox" name="assignable_only" value="1" defaultChecked={params.assignable_only === '1'} />
              Assignable only
            </label>
            <label>
              <span className="afx-visually-hidden">Rows per page</span>
              <SearchSelect name="pageSize" defaultValue={String(pageSize)} className={ui.pageSize}>
                {pageSizes.map((size) => (
                  <option key={size} value={size}>
                    {size} / page
                  </option>
                ))}
              </SearchSelect>
            </label>
            <button type="submit" className={ui.btn}>
              Apply
            </button>
            {hasFilters ? (
              <Link href="/landing-pages" className={`${ui.cardLink} ${ui.pushRight}`}>
                Clear filters
              </Link>
            ) : null}
          </form>

          {!result.ok ? (
            <div className={ui.errorBox} role="alert">
              <b>Unable to load landing pages</b>
              <p>{result.error}</p>
            </div>
          ) : !page || page.items.length === 0 ? (
            hasFilters ? (
              <div className={ui.empty}>
                <b>No landing pages match these filters</b>
                <Link href="/landing-pages" className={ui.btn}>
                  Clear filters
                </Link>
              </div>
            ) : (
              <div className={ui.empty}>
                <b>No landing pages yet</b>
                <p>Create an approved https destination before rotator assignment.</p>
                <Link href="/landing-pages/new" className={ui.btnPrimary}>
                  + New landing page
                </Link>
              </div>
            )
          ) : (
            <>
              <div className={ui.tableWrap}>
                <table className={ui.table}>
                  <caption className="afx-visually-hidden">Landing pages</caption>
                  <colgroup>
                    <col style={{ width: '20%' }} />
                    <col className={ui.colContact} style={{ width: '15%' }} />
                    <col style={{ width: '108px' }} />
                    <col style={{ width: '13%' }} />
                    <col style={{ width: '11%' }} />
                    <col style={{ width: '24%' }} />
                    <col style={{ width: '72px' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col">Label</th>
                      <th scope="col" className={ui.colContact}>
                        Campaign
                      </th>
                      <th scope="col">Status</th>
                      <th scope="col">Health</th>
                      <th scope="col">Assignable</th>
                      <th scope="col">Destination</th>
                      <th scope="col">
                        <span className="afx-visually-hidden">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.items.map((row) => {
                      const campaign = campaignById.get(row.campaign_id);
                      const dest = hostAndPath(row.destination_url);
                      const isAssignable = isAssignableLandingPage(row);
                      return (
                        <tr key={row.id}>
                          <td>
                            <span className={styles.cellStack}>
                              <Link href={`/landing-pages/${row.id}`} className={`${styles.nameLink} ${ui.ellipsis}`}>
                                {row.label}
                              </Link>
                              {row.labels.length ? (
                                <span className={ui.chips}>
                                  {row.labels.slice(0, 3).map((label) => (
                                    <span key={label} className={ui.chip}>
                                      {label}
                                    </span>
                                  ))}
                                </span>
                              ) : null}
                            </span>
                          </td>
                          <td className={ui.colContact}>
                            <span className={styles.cellStack}>
                              <span className={ui.ellipsis}>{campaign?.name ?? `${row.campaign_id.slice(0, 8)}…`}</span>
                              <span className={ui.sub}>{campaign?.status ?? ''}</span>
                            </span>
                          </td>
                          <td>
                            <span className={`${ui.pill} ${ui[LANDING_STATUS_TONE[row.status] ?? 'tone-archived']}`}>{cap(row.status)}</span>
                          </td>
                          <td>
                            <span className={styles.cellStack}>
                              <span className={`${styles.health} ${ui[HEALTH_TONE[row.health_status] ?? 'tone-archived']}`}>
                                <span className={styles.dot} aria-hidden="true" />
                                {cap(row.health_status)}
                              </span>
                              <span className={ui.sub}>{row.health_checked_at ? formatAffiliateDate(row.health_checked_at, timezone) : 'Not checked'}</span>
                            </span>
                          </td>
                          <td>
                            <span className={styles.cellStack}>
                              <b className={isAssignable ? styles.yes : styles.no}>{isAssignable ? 'Yes' : 'No'}</b>
                              <span className={ui.sub}>{assignabilityReason(row)}</span>
                            </span>
                          </td>
                          <td>
                            <span className={styles.cellStack} title={row.destination_url}>
                              <span className={`${ui.mono} ${ui.ellipsis}`}>{dest.host}</span>
                              <span className={`${ui.sub} ${ui.mono} ${ui.ellipsis}`}>{dest.rest}</span>
                            </span>
                          </td>
                          <td className={ui.num}>
                            <span className={ui.actionCluster}>
                              <DeleteRecordButton resource="landing-pages" id={row.id} name={row.label} kind="landing page" />
                              <Link className={ui.openLink} href={`/landing-pages/${row.id}`} aria-label={`Open ${row.label}`}>
                                Open →
                              </Link>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <ul className={ui.cards} aria-label="Landing pages">
                {page.items.map((row) => (
                  <li key={row.id} className={ui.mCard}>
                    <Link href={`/landing-pages/${row.id}`}>
                      <span className={ui.mCardTop}>
                        <b>{row.label}</b>
                        <span className={`${ui.pill} ${ui[LANDING_STATUS_TONE[row.status] ?? 'tone-archived']}`}>{cap(row.status)}</span>
                      </span>
                      <span className={`${ui.sub} ${ui.mono} ${ui.ellipsis}`}>{hostAndPath(row.destination_url).host}</span>
                      <span className={ui.sub}>
                        Health {row.health_status} · {isAssignableLandingPage(row) ? 'assignable' : 'not assignable'}
                      </span>
                    </Link>
                    <DeleteRecordButton resource="landing-pages" id={row.id} name={row.label} kind="landing page" />
                  </li>
                ))}
              </ul>
              <div className={ui.pagination}>
                <PaginationBar
                  page={page.page}
                  totalPages={page.totalPages}
                  total={page.total}
                  pageSize={page.pageSize}
                  hrefForPage={tableHrefFactory('/landing-pages', query)}
                />
              </div>
            </>
          )}
        </section>
        <p className={ui.note}>Only approved pages that aren&apos;t down can be assigned to rotators. Every create and update is audited.</p>
      </div>
    </ClearAdminShell>
  );
}
