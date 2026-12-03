import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import { roleHasPermission, type AppRole } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listAssignments } from '@/lib/affiliate-campaigns/assignment-service';
import { loadAssignmentRefs, loadMissingCampaignRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { buildAssignmentRows, type AffiliateRef, type CampaignRef } from '@/lib/affiliate-campaigns/assignment-view';
import { listAuditLogsAll } from '@/lib/audit/audit-service';
import { loadActorNames } from '@/lib/audit/actor-names';
import {
  auditItemToActivity,
  formatAffiliateDate,
  loadAdminLocale,
} from '@/lib/affiliates/affiliate-view';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { AssignmentsTable, type AssignmentHistoryEntry } from '@/components/assignments-table';
import ui from '../clear-ui.module.css';
import styles from './assignments.module.css';
import { resolveAffiliateLinkOrigin } from '@/lib/affiliate-portal/own-links';
import { activeTrackingHostsByCampaign } from '@/lib/tracking-domains/domain-service';
import { listActiveRotatorOffers, type ActiveRotatorOffer } from '@/lib/rotators/rotator-service';
import { setAssignmentStatusAction } from './actions';

type Params = {
  q?: string;
  status?: string;
  affiliate_id?: string;
  campaign_id?: string;
  page?: string;
  pageSize?: string;
  error?: string;
  saved?: string;
};

type SearchParams = Promise<Params>;

type ListResult = Awaited<ReturnType<typeof listAssignments>>;

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
] as const;

const PAGE_SIZES = [10, 25, 50, 100];

function can(role: string, permission: Parameters<typeof roleHasPermission>[1]): boolean {
  try {
    return roleHasPermission(role as AppRole, permission);
  } catch {
    return false;
  }
}

/** Audit entries per assignment id (affiliate_campaign resource). */
async function loadHistory(timezone: string): Promise<Record<string, AssignmentHistoryEntry[]>> {
  try {
    const result = await listAuditLogsAll({ resource_type: 'affiliate_campaign' });
    if (!result.ok) return {};
    const actors = await loadActorNames(result.value.map((item) => item.actor_id));
    const byId: Record<string, AssignmentHistoryEntry[]> = {};
    for (const item of result.value) {
      if (!item.resource_id) continue;
      (byId[item.resource_id] ??= []).push(auditItemToActivity(item, timezone, actors));
    }
    return byId;
  } catch {
    return {};
  }
}

export default async function AssignmentsPage({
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
  const locale = await loadAdminLocale();
  const [result, allStatuses, refs, history, offers, origin] = await Promise.all([
    listAssignments({
      status: params.status,
      affiliate_id: params.affiliate_id,
      campaign_id: params.campaign_id,
    }),
    // Same filters minus status: feeds the tab counts and the summary cards.
    params.status
      ? listAssignments({ affiliate_id: params.affiliate_id, campaign_id: params.campaign_id })
      : Promise.resolve(null),
    loadAssignmentRefs().catch(() => ({ affiliates: [] as AffiliateRef[], campaigns: { ok: false as const, error: '' } })),
    can(profile.role, 'audit.read') ? loadHistory(locale.timezone) : Promise.resolve(null),
    listActiveRotatorOffers().catch(() => []),
    resolveAffiliateLinkOrigin().catch(() => ''),
  ]);

  const knownCampaigns = refs.campaigns.ok ? refs.campaigns.value : [];
  const referenced = [...(result.ok ? result.value : []), ...(allStatuses?.ok ? allStatuses.value : [])].map((row) => row.campaign_id);
  const campaigns = await loadMissingCampaignRefs(knownCampaigns, referenced);
  const trackingHosts = await activeTrackingHostsByCampaign(referenced).catch(() => ({}));

  return (
    <AssignmentsListScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role }}
      brand={locale.brand}
      timezone={locale.timezone}
      params={params}
      result={result}
      allStatuses={allStatuses}
      affiliates={refs.affiliates}
      campaigns={campaigns}
      campaignTotal={refs.campaigns.ok ? refs.campaigns.total : null}
      history={history}
      offers={offers}
      origin={origin}
      trackingHosts={trackingHosts}
    />
  );
}

export function AssignmentsListScreen({
  user,
  brand,
  timezone,
  params,
  result,
  allStatuses,
  affiliates,
  campaigns,
  campaignTotal = null,
  history,
  offers = [],
  origin = '',
  trackingHosts = {},
}: {
  user: { name: string; detail?: string };
  brand: string;
  timezone: string;
  params: Params;
  result: ListResult;
  allStatuses: ListResult | null;
  affiliates: AffiliateRef[];
  campaigns: CampaignRef[];
  /** Total number of campaigns (for the "of N campaigns" note); null if unknown. */
  campaignTotal?: number | null;
  history: Record<string, AssignmentHistoryEntry[]> | null;
  offers?: ActiveRotatorOffer[];
  origin?: string;
  trackingHosts?: Record<string, string>;
}) {
  const formatDate = (iso: string) => formatAffiliateDate(iso, timezone);
  const rows = result.ok ? buildAssignmentRows(result.value, affiliates, campaigns, formatDate) : [];
  // Search matches the IDs and status as before, and now the names too.
  const filtered = rows.filter((row) =>
    matchesQuery(
      { ...row, affiliate_name: row.affiliate?.name, campaign_name: row.campaign?.name } as unknown as Record<string, unknown>,
      params.q,
      ['affiliate_id', 'campaign_id', 'status', 'affiliate_name', 'campaign_name'],
    ),
  );
  const page = result.ok ? paginateRows(filtered, { page: params.page, pageSize: params.pageSize }) : null;
  const query = {
    q: params.q,
    status: params.status,
    affiliate_id: params.affiliate_id,
    campaign_id: params.campaign_id,
    pageSize: params.pageSize,
  };

  const countSource = allStatuses ?? result;
  const base = countSource.ok ? countSource.value : [];
  const active = base.filter((row) => row.status === 'active');
  const counts: Record<string, number> | null = countSource.ok
    ? { '': base.length, active: active.length, inactive: base.length - active.length }
    : null;
  // Active assignments whose effective payout really differs from the campaign default.
  const withOverride = buildAssignmentRows(active, affiliates, campaigns, formatDate).filter(
    (row) => row.hasOverride && row.effectiveLabel !== row.defaultLabel,
  ).length;
  const kpis = [
    { label: 'Active assignments', value: active.length, note: 'visible to affiliates' },
    {
      label: 'Affiliates with campaigns',
      value: new Set(active.map((row) => row.affiliate_id)).size,
      note: affiliates.length ? `of ${affiliates.length} affiliates` : 'with an active assignment',
    },
    {
      label: 'Campaigns in use',
      value: new Set(active.map((row) => row.campaign_id)).size,
      note: campaignTotal ? `of ${campaignTotal} campaigns` : 'with an active assignment',
    },
    { label: 'Payout overrides', value: withOverride, note: 'active, differ from campaign default' },
  ];

  const validStatus = params.status === 'active' || params.status === 'inactive' ? params.status : undefined;
  const currentStatus = params.status ?? '';
  const hasFilters = Boolean(params.q?.trim() || params.status || params.affiliate_id || params.campaign_id);
  // Keep a filter value selectable even when it isn't in the name lists (e.g. a pasted UUID).
  const affiliateOptions =
    params.affiliate_id && !affiliates.some((a) => a.id === params.affiliate_id)
      ? [{ id: params.affiliate_id, name: `${params.affiliate_id.slice(0, 8)}…`, status: '' }, ...affiliates]
      : affiliates;
  const campaignOptions =
    params.campaign_id && !campaigns.some((c) => c.id === params.campaign_id)
      ? [{ id: params.campaign_id, name: `${params.campaign_id.slice(0, 8)}…` }, ...campaigns]
      : campaigns;
  const banner = params.error
    ? { ok: false, title: 'Action failed', text: params.error }
    : params.saved
      ? { ok: true, title: 'Assignment saved.', text: 'The change was written to the audit log.' }
      : null;
  const dismissHref = buildTableHref('/assignments', { ...query, page: params.page });
  const pageSizes = page && !PAGE_SIZES.includes(page.pageSize) ? [...PAGE_SIZES, page.pageSize].sort((a, b) => a - b) : PAGE_SIZES;

  return (
    <ClearAdminShell brand={brand} activeHref="/assignments" user={user} crumbs={[{ label: 'Partners' }, { label: 'Assignments' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Affiliate campaign assignments</h1>
            <p className={ui.lede}>Assign campaigns to affiliates and record payout overrides with an audit trail.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/assignments/new" className={ui.btnPrimary}>
              + New assignment
            </Link>
          </div>
        </header>

        {banner ? (
          <div className={`${ui.banner} ${banner.ok ? ui.bannerOk : ui.bannerBad}`} role={banner.ok ? 'status' : 'alert'}>
            <b>{banner.title}</b>
            <span>{banner.text}</span>
            <Link href={dismissHref} className={ui.dismiss}>
              Dismiss
            </Link>
          </div>
        ) : null}

        {countSource.ok ? (
          <div className={ui.kpis}>
            {kpis.map((kpi) => (
              <div key={kpi.label} className={ui.kpi}>
                <span>{kpi.label}</span>
                <b>{kpi.value}</b>
                <small>{kpi.note}</small>
              </div>
            ))}
          </div>
        ) : null}

        <section className={ui.card} aria-label="Assignments">
          <div className={styles.filters}>
            <nav className={ui.tabs} aria-label="Filter by status">
              {STATUS_TABS.map((tab) => (
                <Link
                  key={tab.value || 'all'}
                  className={ui.tab}
                  href={buildTableHref(
                    '/assignments',
                    { q: params.q, affiliate_id: params.affiliate_id, campaign_id: params.campaign_id, pageSize: params.pageSize },
                    { status: tab.value || undefined },
                  )}
                  aria-current={currentStatus === tab.value ? 'page' : undefined}
                >
                  {tab.label}
                  {counts ? <span className={ui.tabCount}>{counts[tab.value] ?? 0}</span> : null}
                </Link>
              ))}
            </nav>
            <form method="get" role="search" className={styles.filters}>
              {validStatus ? <input type="hidden" name="status" value={validStatus} /> : null}
              <label className={styles.filterSelect}>
                <span>Affiliate</span>
                <SearchSelect name="affiliate_id" defaultValue={params.affiliate_id ?? ''}>
                  <option value="">All affiliates</option>
                  {affiliateOptions.map((affiliate) => (
                    <option key={affiliate.id} value={affiliate.id}>
                      {affiliate.name}
                    </option>
                  ))}
                </SearchSelect>
              </label>
              <label className={styles.filterSelect}>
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
              <label className={styles.filterSelect}>
                <span>Search</span>
                <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Name or ID" />
              </label>
              <label>
                <span className="afx-visually-hidden">Rows per page</span>
                <SearchSelect name="pageSize" defaultValue={String(page?.pageSize ?? 25)} className={ui.pageSize}>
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
            </form>
            {hasFilters ? (
              <Link href="/assignments" className={styles.clear}>
                Clear filters
              </Link>
            ) : null}
          </div>

          {!result.ok ? (
            <div className={ui.errorBox} role="alert">
              <b>Unable to load assignments</b>
              <p>{result.error}</p>
            </div>
          ) : !page || page.items.length === 0 ? (
            hasFilters ? (
              <div className={ui.empty}>
                <b>No assignments match these filters</b>
                <p>Try another affiliate, campaign or status.</p>
                <Link href="/assignments" className={ui.btn}>
                  Clear filters
                </Link>
              </div>
            ) : (
              <div className={ui.empty}>
                <b>No assignments yet</b>
                <p>Assign an affiliate to an active campaign to enable links.</p>
                <Link href="/assignments/new" className={ui.btnPrimary}>
                  + New assignment
                </Link>
              </div>
            )
          ) : (
            <>
              <AssignmentsTable rows={page.items} statusAction={setAssignmentStatusAction} history={history} offers={offers} origin={origin} trackingHosts={trackingHosts} timeZone={timezone} />
              <div className={`${ui.pagination} ${styles.footRow}`}>
                <PaginationBar
                  page={page.page}
                  totalPages={page.totalPages}
                  total={page.total}
                  pageSize={page.pageSize}
                  hrefForPage={tableHrefFactory('/assignments', query)}
                />
              </div>
            </>
          )}
        </section>
        <p className={ui.note}>Affiliates only see their own active assignments. Every assign, unassign and override change is audited.</p>
      </div>
    </ClearAdminShell>
  );
}
