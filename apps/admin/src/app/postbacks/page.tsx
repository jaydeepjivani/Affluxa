import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import { POSTBACK_STATUSES, type PostbackConfig, type PostbackLog } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listPostbackConfigs, listPostbackLogs } from '@/lib/postbacks/postback-service';
import { loadAssignmentRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';
import { logSummary, successRate } from '@/lib/postbacks/postback-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { PostbacksTable, type PostbackRow } from '@/components/postbacks-table';
import ui from '../clear-ui.module.css';
import styles from './postbacks.module.css';

type Params = {
  error?: string;
  saved?: string;
  q?: string;
  status?: string;
  page?: string;
  pageSize?: string;
};

type SearchParams = Promise<Params>;
type ConfigsResult = Awaited<ReturnType<typeof listPostbackConfigs>>;
type Ref = { id: string; name: string };

const PAGE_SIZES = [10, 25, 50, 100];
const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export default async function PostbacksPage({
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
  const [configs, logs, refs, locale] = await Promise.all([
    listPostbackConfigs(),
    listPostbackLogs().catch(() => null),
    loadAssignmentRefs().catch(() => null),
    loadAdminLocale(),
  ]);

  return (
    <PostbacksListScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      params={params}
      configs={configs}
      logs={logs && logs.ok ? logs.value : []}
      affiliates={refs ? refs.affiliates.map(({ id, name }) => ({ id, name })) : []}
      campaigns={refs && refs.campaigns.ok ? refs.campaigns.value.map(({ id, name }) => ({ id, name })) : []}
    />
  );
}

export function PostbacksListScreen({
  user,
  brand,
  timezone,
  params,
  configs,
  logs,
  affiliates,
  campaigns,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  params: Params;
  configs: ConfigsResult;
  /** Recent dispatch logs, newest first (for last delivery and success rates). */
  logs: PostbackLog[];
  affiliates: Ref[];
  campaigns: Ref[];
}) {
  const all: PostbackConfig[] = configs.ok ? configs.value : [];
  const filtered = all.filter((row) => {
    if (params.status && row.status !== params.status) return false;
    return matchesQuery(row as unknown as Record<string, unknown>, params.q, [
      'name',
      'affiliate_id',
      'status',
      'http_method',
      'url_template',
    ]);
  });
  const page = configs.ok ? paginateRows(filtered, { page: params.page, pageSize: params.pageSize }) : null;
  const query = { q: params.q, status: params.status, pageSize: params.pageSize };
  const { status: _omit, ...withoutStatus } = query;
  void _omit;

  const affiliateName = new Map(affiliates.map((a) => [a.id, a.name]));
  const campaignName = new Map(campaigns.map((c) => [c.id, c.name]));
  const logsByConfig = new Map<string, PostbackLog[]>();
  for (const log of logs) {
    const list = logsByConfig.get(log.postback_config_id) ?? [];
    list.push(log);
    logsByConfig.set(log.postback_config_id, list);
  }

  const rows: PostbackRow[] = (page?.items ?? []).map((config) => {
    const own = logsByConfig.get(config.id) ?? [];
    return {
      ...config,
      affiliateName: affiliateName.get(config.affiliate_id) ?? `${config.affiliate_id.slice(0, 8)}…`,
      campaignName: config.campaign_id ? campaignName.get(config.campaign_id) ?? `${config.campaign_id.slice(0, 8)}…` : 'All campaigns',
      last: own[0] ? { outcome: own[0].outcome, when: formatAffiliateDateTime(own[0].created_at, timezone) } : null,
      deliveries: own.slice(0, 5).map((log) => ({
        id: log.id,
        outcome: log.outcome,
        summary: logSummary(log),
        when: formatAffiliateDateTime(log.created_at, timezone),
      })),
      rate: successRate(own),
    };
  });

  const counts = new Map<string, number>([['', all.length]]);
  for (const status of POSTBACK_STATUSES) counts.set(status, all.filter((row) => row.status === status).length);
  const failed = logs.filter((log) => log.outcome === 'failed').length;
  const lastLog = logs[0];
  const hasFilters = Boolean(params.q?.trim() || params.status);
  const pageSize = page?.pageSize ?? 25;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);

  return (
    <ClearAdminShell brand={brand} activeHref="/postbacks" user={user} crumbs={[{ label: 'Traffic' }, { label: 'Postbacks' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Configured postbacks</h1>
            <p className={ui.lede}>SSRF-safe postback URLs, macros, and firing events for affiliates.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/postbacks/dispatch" className={ui.btn}>
              Manual dispatch
            </Link>
            <Link href="/postbacks/logs" className={ui.btn}>
              Dispatch logs
            </Link>
            <Link href="/postbacks/new" className={ui.btnPrimary}>
              Add new postback
            </Link>
          </div>
        </header>

        {params.error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Postback error</b>
            <span>{params.error}</span>
          </div>
        ) : null}
        {params.saved ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            Postback configuration saved.
          </p>
        ) : null}

        {configs.ok ? (
          <div className={ui.kpis}>
            <div className={ui.kpi}>
              <span>Configs</span>
              <b>{all.length}</b>
              <small>{counts.get('active') ?? 0} active</small>
            </div>
            <div className={ui.kpi}>
              <span>Recent deliveries</span>
              <b>{logs.length}</b>
              <small>{lastLog ? `Last ${formatAffiliateDateTime(lastLog.created_at, timezone)}` : 'None yet'}</small>
            </div>
            <div className={ui.kpi}>
              <span>Success rate</span>
              <b>{successRate(logs)}</b>
              <small>Sent requests only</small>
            </div>
            <div className={ui.kpi}>
              <span>Failed</span>
              <b>{failed}</b>
              <small>Across all postbacks</small>
            </div>
          </div>
        ) : null}

        {failed > 0 ? (
          <Link href="/postbacks/logs?outcome=failed" className={styles.failBanner}>
            <b>
              {failed} failed {failed === 1 ? 'delivery' : 'deliveries'}
            </b>
            <span>Check the response status and error for each attempt.</span>
            <span>View failed →</span>
          </Link>
        ) : null}

        <section className={ui.card} aria-label="Postback configs">
          <div className={ui.toolbar}>
            <nav className={ui.tabs} aria-label="Filter by status">
              {[{ value: '', label: 'All' }, ...POSTBACK_STATUSES.map((s) => ({ value: s, label: cap(s) }))].map((tab) => (
                <Link
                  key={tab.value || 'all'}
                  className={ui.tab}
                  href={buildTableHref('/postbacks', withoutStatus, { status: tab.value || undefined })}
                  aria-current={(params.status ?? '') === tab.value ? 'page' : undefined}
                >
                  {tab.label}
                  {configs.ok ? <span className={ui.tabCount}>{counts.get(tab.value) ?? 0}</span> : null}
                </Link>
              ))}
            </nav>
            {hasFilters ? (
              <Link href="/postbacks" className={`${ui.cardLink} ${ui.pushRight}`}>
                Clear filters
              </Link>
            ) : null}
          </div>
          <form method="get" role="search" className={styles.filters}>
            {params.status ? <input type="hidden" name="status" value={params.status} /> : null}
            <label className={styles.box}>
              <span>Search</span>
              <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Name, affiliate, URL" />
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

          {!configs.ok ? (
            <div className={ui.errorBox} role="alert">
              <b>Unable to load configs</b>
              <p>{configs.error}</p>
            </div>
          ) : !page || page.items.length === 0 ? (
            hasFilters && all.length ? (
              <div className={ui.empty}>
                <b>No postbacks match these filters</b>
                <Link href="/postbacks" className={ui.btn}>
                  Clear filters
                </Link>
              </div>
            ) : (
              <div className={ui.empty}>
                <b>No postbacks</b>
                <p>Create a configuration to start dispatching.</p>
                <Link href="/postbacks/new" className={ui.btnPrimary}>
                  Add new postback
                </Link>
              </div>
            )
          ) : (
            <>
              <PostbacksTable rows={rows} />
              <div className={ui.pagination}>
                <PaginationBar
                  page={page.page}
                  totalPages={page.totalPages}
                  total={page.total}
                  pageSize={page.pageSize}
                  hrefForPage={tableHrefFactory('/postbacks', query)}
                />
              </div>
            </>
          )}
        </section>
        <p className={ui.note}>
          Delivery figures cover the most recent logged attempts. URL templates are validated on save and again before every dispatch. Secrets are write-only and never shown.
        </p>
      </div>
    </ClearAdminShell>
  );
}
