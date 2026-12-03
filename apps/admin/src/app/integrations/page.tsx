import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import { INTEGRATION_STATUSES, type IntegrationRecord } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listIntegrationKeys, listIntegrations, listRequestLogs } from '@/lib/integration/admin-service';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { cap, requestLogStats, tabValues } from '@/lib/integration/integration-view';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { IntegrationListTable, type IntegrationListRow } from '@/components/integration-list-table';
import ui from '../clear-ui.module.css';
import styles from './integrations.module.css';

type Params = {
  q?: string;
  status?: string;
  page?: string;
  pageSize?: string;
};

type SearchParams = Promise<Params>;
type IntegrationsResult = Awaited<ReturnType<typeof listIntegrations>>;
export type RecentLog = { integration_id: string; outcome: string; duration_ms: number; status_code: number; received_at: string };

const PAGE_SIZES = [10, 25, 50, 100];

function filterIntegrations(rows: IntegrationRecord[], params: Params) {
  return rows.filter((row) => {
    if (params.status && row.status !== params.status) return false;
    return matchesQuery(row as unknown as Record<string, unknown>, params.q, ['name', 'slug', 'status']);
  });
}

export default async function IntegrationsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  let profile;
  try {
    profile = await requirePermission('integrations.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const [integrations, logs, locale] = await Promise.all([
    listIntegrations(),
    listRequestLogs({ limit: 200 }).catch(() => null),
    loadAdminLocale(),
  ]);

  // Active key counts only for the integrations on the visible page.
  let keyCounts: Record<string, number> | null = null;
  if (integrations.ok) {
    const visible = paginateRows(filterIntegrations(integrations.value, params), { page: params.page, pageSize: params.pageSize }).items;
    const results = await Promise.all(visible.map((row) => listIntegrationKeys(row.id).catch(() => null)));
    keyCounts = {};
    visible.forEach((row, index) => {
      const result = results[index];
      if (result && result.ok && keyCounts) keyCounts[row.id] = result.value.filter((key) => key.status === 'active').length;
    });
  }

  return (
    <IntegrationsListScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      params={params}
      integrations={integrations}
      logs={logs && logs.ok ? logs.value : null}
      keyCounts={keyCounts}
    />
  );
}

export function IntegrationsListScreen({
  user,
  brand,
  timezone,
  params,
  integrations,
  logs,
  keyCounts,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  params: Params;
  integrations: IntegrationsResult;
  /** Latest request logs (newest first, up to 200); null when they couldn't be loaded. */
  logs: RecentLog[] | null;
  /** Active key count per integration id (visible page only); null/missing → unknown. */
  keyCounts: Record<string, number> | null;
}) {
  const all = integrations.ok ? integrations.value : [];
  const filtered = filterIntegrations(all, params);
  const page = paginateRows(filtered, { page: params.page, pageSize: params.pageSize });
  const query = { q: params.q, status: params.status, pageSize: params.pageSize };
  const { status: _omit, ...withoutStatus } = query;
  void _omit;

  const logsByIntegration = new Map<string, RecentLog[]>();
  for (const log of logs ?? []) {
    const list = logsByIntegration.get(log.integration_id) ?? [];
    list.push(log);
    logsByIntegration.set(log.integration_id, list);
  }

  const rows: IntegrationListRow[] = page.items.map((row) => {
    const own = logsByIntegration.get(row.id) ?? [];
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      slug: row.slug,
      status: row.status,
      rate: row.rate_limit_per_minute,
      activeKeys: keyCounts && row.id in keyCounts ? keyCounts[row.id] : null,
      requests: logs ? own.length : null,
      failed: requestLogStats(own).failed,
      last: own[0] ? formatAffiliateDateTime(own[0].received_at, timezone) : null,
    };
  });

  const counts = new Map<string, number>([['', all.length]]);
  for (const status of tabValues(INTEGRATION_STATUSES, params.status)) {
    if (status) counts.set(status, all.filter((row) => row.status === status).length);
  }
  const stats = logs ? requestLogStats(logs) : null;
  const hasFilters = Boolean(params.q?.trim() || params.status);
  const pageSize = page.pageSize;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);

  const newButton = (
    <Link href="/integrations/new" className={ui.btnPrimary}>
      New integration
    </Link>
  );

  return (
    <ClearAdminShell brand={brand} activeHref="/integrations" user={user} crumbs={[{ label: 'Platform' }, { label: 'Integrations' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Integrations</h1>
            <p className={ui.lede}>CI4 lead ingestion credentials and mappings.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/integrations/webhook" className={ui.btn}>
              CI4 webhook API
            </Link>
            <Link href="/integrations/request-logs" className={ui.btn}>
              Recent request logs
            </Link>
            {newButton}
          </div>
        </header>

        {integrations.ok && all.length ? (
          <div className={ui.kpis}>
            <div className={ui.kpi}>
              <span>Integrations</span>
              <b>{all.length}</b>
              <small>{counts.get('active') ?? 0} active</small>
            </div>
            <div className={ui.kpi}>
              <span>Recent requests</span>
              <b>{stats ? stats.total : '—'}</b>
              <small>{logs && logs[0] ? `Latest ${formatAffiliateDateTime(logs[0].received_at, timezone)}` : 'None logged yet'}</small>
            </div>
            <div className={ui.kpi}>
              <span>Rejected · errors</span>
              <b>{stats ? stats.failed : '—'}</b>
              <small>{stats ? `${stats.counts.duplicate ?? 0} duplicates` : 'Logs unavailable'}</small>
            </div>
            <div className={ui.kpi}>
              <span>Not active</span>
              <b>{all.length - (counts.get('active') ?? 0)}</b>
              <small>Calls get 403 while inactive</small>
            </div>
          </div>
        ) : null}

        <section className={ui.card} aria-label="Integrations">
          <div className={ui.toolbar}>
            <nav className={ui.tabs} aria-label="Filter by status">
              {tabValues(INTEGRATION_STATUSES, params.status).map((value) => (
                <Link
                  key={value || 'all'}
                  className={ui.tab}
                  href={buildTableHref('/integrations', withoutStatus, { status: value || undefined })}
                  aria-current={(params.status ?? '') === value ? 'page' : undefined}
                >
                  {value ? cap(value) : 'All'}
                  {integrations.ok ? <span className={ui.tabCount}>{counts.get(value) ?? 0}</span> : null}
                </Link>
              ))}
            </nav>
            {hasFilters ? (
              <Link href="/integrations" className={`${ui.cardLink} ${ui.pushRight}`}>
                Clear filters
              </Link>
            ) : null}
          </div>
          <form method="get" role="search" className={styles.filters}>
            {params.status ? <input type="hidden" name="status" value={params.status} /> : null}
            <label className={styles.box}>
              <span>Search</span>
              <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Name or slug" />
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

          {!integrations.ok ? (
            <div className={ui.errorBox} role="alert">
              <b>Unable to load integrations</b>
              <p>{integrations.error}</p>
            </div>
          ) : page.items.length === 0 ? (
            hasFilters && all.length ? (
              <div className={ui.empty}>
                <b>No integrations match</b>
                <p>Nothing matches these filters.</p>
                <Link href="/integrations" className={ui.btn}>
                  Clear filters
                </Link>
              </div>
            ) : (
              <div className={ui.empty}>
                <b>No integrations yet</b>
                <p>Create a CI4 integration, issue an HMAC key once, then configure field mappings.</p>
                {newButton}
              </div>
            )
          ) : (
            <>
              <IntegrationListTable rows={rows} />
              <div className={ui.pagination}>
                <PaginationBar
                  page={page.page}
                  totalPages={page.totalPages}
                  total={page.total}
                  pageSize={page.pageSize}
                  hrefForPage={tableHrefFactory('/integrations', query)}
                />
              </div>
            </>
          )}
        </section>

        {stats && stats.total ? (
          <Link href="/integrations/request-logs" className={styles.logsLink}>
            <b>Recent request logs</b>
            <span className={ui.muted}>
              {stats.total} requests · {stats.counts.rejected ?? 0} rejected · {stats.counts.error ?? 0} errors
            </span>
            <span>View request logs →</span>
          </Link>
        ) : null}
        <p className={ui.note}>
          Request figures cover the latest {logs ? logs.length : 0} logged calls. Key secrets are shown once when issued and never displayed again.
        </p>
      </div>
    </ClearAdminShell>
  );
}
