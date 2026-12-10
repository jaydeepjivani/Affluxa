import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PaginationBar, SearchSelect } from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { listTrackingLinks, type TrackingLinkRecord } from '@/lib/tracking/tracking-link-service';
import { loadAssignmentRefs, loadMissingCampaignRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';
import { linkTags } from '@/lib/tracking/tracking-link-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { CopyButton } from '@/components/copy-button';
import { TrackingLinksTable, type TrackingLinkRow } from '@/components/tracking-links-table';
import ui from '../clear-ui.module.css';
import styles from './tracking-links.module.css';

type Params = {
  error?: string;
  saved?: string;
  click_id?: string;
  q?: string;
  /** Optional filters (additive). */
  affiliate_id?: string;
  campaign_id?: string;
  page?: string;
  pageSize?: string;
};

type SearchParams = Promise<Params>;
type ListResult = Awaited<ReturnType<typeof listTrackingLinks>>;
type Ref = { id: string; name: string };

const PAGE_SIZES = [10, 25, 50, 100];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SEARCH_KEYS = ['click_id', 'affiliate_id', 'campaign_id', 'generated_url', 'base_url'];
/** dbListTrackingLinks returns at most this many (newest first). */
const LIST_CAP = 500;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Request time on the server (passed down so the screen stays pure). */
function requestTime(): number {
  return Date.now();
}

export default async function TrackingLinksPage({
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
  const valid = (id?: string) => (id && UUID_RE.test(id) ? id : undefined);
  const [result, refs, locale] = await Promise.all([
    // Filter in the query when possible so links beyond the newest 500 still show.
    listTrackingLinks({ affiliate_id: valid(params.affiliate_id), campaign_id: valid(params.campaign_id) }),
    loadAssignmentRefs().catch(() => null),
    loadAdminLocale(),
  ]);
  const knownCampaigns = refs && refs.campaigns.ok ? refs.campaigns.value : [];
  const campaigns = result.ok
    ? await loadMissingCampaignRefs(knownCampaigns, result.value.map((row) => row.campaign_id))
    : knownCampaigns;

  return (
    <TrackingLinksListScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      now={requestTime()}
      params={params}
      result={result}
      affiliates={refs ? refs.affiliates.map(({ id, name }) => ({ id, name })) : []}
      campaigns={campaigns.map(({ id, name }) => ({ id, name }))}
    />
  );
}

export function TrackingLinksListScreen({
  user,
  brand,
  timezone,
  now,
  params,
  result,
  affiliates,
  campaigns,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  /** Server time (ms) for the "last 7 days" figure. */
  now: number;
  params: Params;
  result: ListResult;
  affiliates: Ref[];
  campaigns: Ref[];
}) {
  const affiliateName = new Map(affiliates.map((a) => [a.id, a.name]));
  const campaignName = new Map(campaigns.map((c) => [c.id, c.name]));
  const nameOf = (map: Map<string, string>, id: string) => map.get(id) ?? `${id.slice(0, 8)}…`;

  const all: TrackingLinkRecord[] = result.ok ? result.value : [];
  const filtered = all.filter((row) => {
    if (params.affiliate_id && row.affiliate_id !== params.affiliate_id) return false;
    if (params.campaign_id && row.campaign_id !== params.campaign_id) return false;
    return matchesQuery(
      { ...row, affiliate_name: affiliateName.get(row.affiliate_id), campaign_name: campaignName.get(row.campaign_id) } as unknown as Record<string, unknown>,
      params.q,
      [...SEARCH_KEYS, 'affiliate_name', 'campaign_name'],
    );
  });
  const page = result.ok ? paginateRows(filtered, { page: params.page, pageSize: params.pageSize }) : null;
  const query = {
    q: params.q,
    affiliate_id: params.affiliate_id,
    campaign_id: params.campaign_id,
    pageSize: params.pageSize,
  };

  const rows: TrackingLinkRow[] = (page?.items ?? []).map((row) => ({
    id: row.id,
    click_id: row.click_id,
    affiliateName: nameOf(affiliateName, row.affiliate_id),
    campaignName: nameOf(campaignName, row.campaign_id),
    generated_url: row.generated_url,
    base_url: row.base_url,
    params: row.params,
    tags: linkTags(row.params),
    created: formatAffiliateDateTime(row.created_at, timezone),
  }));

  const hasFilters = Boolean(params.q?.trim() || params.affiliate_id || params.campaign_id);
  const recent = filtered.filter((row) => now - Date.parse(row.created_at) < WEEK_MS).length;
  const pairs = new Set(filtered.map((row) => `${row.affiliate_id}:${row.campaign_id}`)).size;
  const affiliateCount = new Set(filtered.map((row) => row.affiliate_id)).size;
  // Figures come from the loaded rows; say so when the list hit the query cap.
  const capped = all.length >= LIST_CAP;
  const atLeast = (n: number) => (capped ? `${n}+` : String(n));
  const savedLink = params.saved && params.click_id ? all.find((row) => row.click_id === params.click_id) : undefined;
  const pageSize = page?.pageSize ?? 25;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);
  const withCurrent = (list: Ref[], id?: string) => (id && !list.some((item) => item.id === id) ? [{ id, name: `${id.slice(0, 8)}…` }, ...list] : list);

  return (
    <ClearAdminShell brand={brand} activeHref="/tracking-links" user={user} crumbs={[{ label: 'Traffic' }, { label: 'Tracking Links' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Tracking Links</h1>
            <p className={ui.lede}>Generate campaign/affiliate links with locked attribution and click IDs.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/tracking-links/test" className={ui.btn}>
              Test partner link
            </Link>
            <Link href="/rotators" className={ui.btn}>
              Link rotators
            </Link>
            <Link href="/tracking-links/new" className={ui.btnPrimary}>
              Create tracking link
            </Link>
          </div>
        </header>

        {params.error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Could not generate link</b>
            <span>{params.error}</span>
          </div>
        ) : null}
        {params.saved ? (
          <div className={`${ui.banner} ${ui.bannerOk}`} role="status">
            <span>Link generated{params.click_id ? ` (${params.click_id})` : ''}.</span>
            <span className={`${styles.rowActions} ${ui.pushRight}`}>
              {savedLink ? <CopyButton value={savedLink.generated_url} label="Copy link" className={styles.copy} /> : null}
              <Link href="/tracking-links/new" className={`${ui.btn} ${ui.btnSm}`}>
                Create another
              </Link>
            </span>
          </div>
        ) : null}

        {result.ok ? (
          <div className={ui.kpis}>
            <div className={ui.kpi}>
              <span>Links</span>
              <b>{atLeast(filtered.length)}</b>
              <small>{capped ? `Newest ${LIST_CAP} loaded` : hasFilters ? 'Matching filters' : 'Generated in total'}</small>
            </div>
            <div className={ui.kpi}>
              <span>Last 7 days</span>
              <b>{capped && recent === filtered.length ? `${recent}+` : recent}</b>
              <small>New links</small>
            </div>
            <div className={ui.kpi}>
              <span>Pairs</span>
              <b>{atLeast(pairs)}</b>
              <small>Affiliate × campaign</small>
            </div>
            <div className={ui.kpi}>
              <span>Affiliates</span>
              <b>{atLeast(affiliateCount)}</b>
              <small>With at least one link</small>
            </div>
          </div>
        ) : null}

        <section className={ui.card} aria-labelledby="tl-title">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="tl-title">
              Generated tracking links
            </h2>
            {hasFilters ? (
              <Link href="/tracking-links" className={ui.cardLink}>
                Clear filters
              </Link>
            ) : null}
          </div>
          <form method="get" role="search" className={styles.filters}>
            <label className={styles.box}>
              <span>Search</span>
              <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Click ID, affiliate, campaign, URL" />
            </label>
            <label className={styles.box}>
              <span>Affiliate</span>
              <SearchSelect name="affiliate_id" defaultValue={params.affiliate_id ?? ''}>
                <option value="">All</option>
                {withCurrent(affiliates, params.affiliate_id).map((affiliate) => (
                  <option key={affiliate.id} value={affiliate.id}>
                    {affiliate.name}
                  </option>
                ))}
              </SearchSelect>
            </label>
            <label className={styles.box}>
              <span>Campaign</span>
              <SearchSelect name="campaign_id" defaultValue={params.campaign_id ?? ''}>
                <option value="">All</option>
                {withCurrent(campaigns, params.campaign_id).map((campaign) => (
                  <option key={campaign.id} value={campaign.id}>
                    {campaign.name}
                  </option>
                ))}
              </SearchSelect>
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
          </form>

          {!result.ok ? (
            <div className={ui.errorBox} role="alert">
              <b>Unable to load links</b>
              <p>{result.error}</p>
            </div>
          ) : !page || page.items.length === 0 ? (
            hasFilters ? (
              <div className={ui.empty}>
                <b>No links match these filters</b>
                <Link href="/tracking-links" className={ui.btn}>
                  Clear filters
                </Link>
              </div>
            ) : (
              <div className={ui.empty}>
                <b>No generated links yet</b>
                <p>Create a tracking link for an affiliate/campaign pair.</p>
                <Link href="/tracking-links/new" className={ui.btnPrimary}>
                  Create tracking link
                </Link>
              </div>
            )
          ) : (
            <>
              <TrackingLinksTable rows={rows} />
              <div className={ui.pagination}>
                <PaginationBar
                  page={page.page}
                  totalPages={page.totalPages}
                  total={page.total}
                  pageSize={page.pageSize}
                  hrefForPage={tableHrefFactory('/tracking-links', query)}
                />
              </div>
            </>
          )}
        </section>
        <p className={ui.note}>
          <b>Locked attribution.</b> affiliate_id, campaign_id and click_id are set by the server; values already in a base URL are overwritten, so a
          shared link can&apos;t be re-attributed.
        </p>
      </div>
    </ClearAdminShell>
  );
}
