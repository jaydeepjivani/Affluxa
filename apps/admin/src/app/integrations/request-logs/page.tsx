import type { ReactNode } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { listIntegrations, listRequestLogs } from '@/lib/integration/admin-service';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { REQUEST_LOG_OUTCOMES, cap, durationLabel, requestLogStats, tabValues } from '@/lib/integration/integration-view';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { IntegrationRequestLogsTable, type RequestLogRow } from '@/components/integration-request-logs-table';
import ui from '../../clear-ui.module.css';
import styles from '../integrations.module.css';

type Params = {
  q?: string;
  outcome?: string;
  /** Optional: only calls for one integration (passed to listRequestLogs). */
  integration_id?: string;
  page?: string;
  pageSize?: string;
};

type SearchParams = Promise<Params>;
type LogsResult = Awaited<ReturnType<typeof listRequestLogs>>;
type Ref = { id: string; name: string };

const PAGE_SIZES = [10, 25, 50, 100];
const SEARCH_KEYS = ['request_id', 'path', 'outcome', 'error_code', 'method'];

export default async function IntegrationRequestLogsPage({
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
  const integrationId = params.integration_id?.trim() || undefined;
  const [logs, integrations, locale] = await Promise.all([
    listRequestLogs({ q: params.q, limit: 200, integrationId }),
    listIntegrations().catch(() => null),
    loadAdminLocale(),
  ]);

  return (
    <IntegrationRequestLogsScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      params={params}
      logs={logs}
      integrations={integrations && integrations.ok ? integrations.value.map(({ id, name }) => ({ id, name })) : []}
    />
  );
}

export function IntegrationRequestLogsScreen({
  user,
  brand,
  timezone,
  params,
  logs,
  integrations,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  params: Params;
  logs: LogsResult;
  integrations: Ref[];
}) {
  const header = (
    <header className={ui.header}>
      <div className={ui.headerText}>
        <h1 className={ui.title}>Recent request logs</h1>
        <p className={ui.lede}>Inbound CI4 integration calls. Secrets and unnecessary PII are redacted.</p>
      </div>
      <div className={ui.headerActions}>
        <Link href="/integrations" className={ui.btn}>
          Back to integrations
        </Link>
        <Link href="/integrations/webhook" className={ui.btn}>
          CI4 webhook API
        </Link>
      </div>
    </header>
  );
  const shell = (children: ReactNode) => (
    <ClearAdminShell
      brand={brand}
      activeHref="/integrations"
      user={user}
      crumbs={[{ label: 'Platform' }, { label: 'Integrations', href: '/integrations' }, { label: 'Request logs' }]}
    >
      <div className={ui.page}>
        {header}
        {children}
      </div>
    </ClearAdminShell>
  );

  if (!logs.ok) {
    return shell(
      <div className={ui.errorBox} role="alert">
        <b>Unable to load request logs</b>
        <p>{logs.error}</p>
        <div>
          <Link href={buildTableHref('/integrations/request-logs', { ...params })} className={ui.btn}>
            Try again
          </Link>
        </div>
      </div>,
    );
  }

  const searched = logs.value.filter((row) => matchesQuery(row as unknown as Record<string, unknown>, params.q, SEARCH_KEYS));
  const filtered = searched.filter((row) => !params.outcome || row.outcome === params.outcome);
  const page = paginateRows(filtered, { page: params.page, pageSize: params.pageSize });
  const query = { q: params.q, outcome: params.outcome, integration_id: params.integration_id, pageSize: params.pageSize };
  const { outcome: _omit, ...withoutOutcome } = query;
  void _omit;

  const names = new Map(integrations.map((i) => [i.id, i.name]));
  const integrationOptions =
    params.integration_id && !names.has(params.integration_id)
      ? [{ id: params.integration_id, name: `${params.integration_id.slice(0, 8)}…` }, ...integrations]
      : integrations;
  const stats = requestLogStats(logs.value);
  const countFor = (outcome: string) => (outcome ? searched.filter((row) => row.outcome === outcome).length : searched.length);
  const hasFilters = Boolean(params.q?.trim() || params.outcome || params.integration_id);
  const pageSize = page.pageSize;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);

  const rows: RequestLogRow[] = page.items.map((log) => ({
    id: log.id,
    integration_id: log.integration_id,
    integrationName: names.get(log.integration_id) ?? `${log.integration_id.slice(0, 8)}…`,
    request_id: log.request_id,
    method: log.method,
    path: log.path,
    status_code: log.status_code,
    outcome: log.outcome,
    error_code: log.error_code,
    duration_ms: log.duration_ms,
    received: formatAffiliateDateTime(log.received_at, timezone),
  }));

  return shell(
    <>
      {logs.value.length ? (
        <div className={ui.kpis}>
          <div className={ui.kpi}>
            <span>Requests</span>
            <b>{stats.total}</b>
            <small>Latest {stats.total === 200 ? '200 (API limit)' : 'logged'}</small>
          </div>
          <div className={ui.kpi}>
            <span>Success</span>
            <b>{stats.counts.success ?? 0}</b>
            <small>{stats.counts.duplicate ?? 0} duplicates</small>
          </div>
          <div className={ui.kpi}>
            <span>Rejected · errors</span>
            <b>{stats.failed}</b>
            <small>
              {stats.counts.rejected ?? 0} rejected · {stats.counts.error ?? 0} errors
            </small>
          </div>
          <div className={ui.kpi}>
            <span>p95 time</span>
            <b>{durationLabel(stats.p95)}</b>
            <small>Across these requests</small>
          </div>
        </div>
      ) : null}

      <section className={ui.card} aria-label="Request logs">
        <div className={ui.toolbar}>
          <nav className={ui.tabs} aria-label="Filter by outcome">
            {tabValues(REQUEST_LOG_OUTCOMES, params.outcome).map((value) => (
              <Link
                key={value || 'all'}
                className={ui.tab}
                href={buildTableHref('/integrations/request-logs', withoutOutcome, { outcome: value || undefined })}
                aria-current={(params.outcome ?? '') === value ? 'page' : undefined}
              >
                {value ? cap(value) : 'All'}
                <span className={ui.tabCount}>{countFor(value)}</span>
              </Link>
            ))}
          </nav>
          {hasFilters ? (
            <Link href="/integrations/request-logs" className={`${ui.cardLink} ${ui.pushRight}`}>
              Clear filters
            </Link>
          ) : null}
        </div>
        <form method="get" role="search" className={styles.filters}>
          {params.outcome ? <input type="hidden" name="outcome" value={params.outcome} /> : null}
          <label className={styles.box}>
            <span>Search</span>
            <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Request ID, path, outcome" />
          </label>
          <label className={styles.box}>
            <span>Integration</span>
            <SearchSelect name="integration_id" defaultValue={params.integration_id ?? ''}>
              <option value="">All integrations</option>
              {integrationOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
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

        {page.items.length === 0 ? (
          hasFilters && logs.value.length ? (
            <div className={ui.empty}>
              <b>No requests match</b>
              <p>No logged calls match these filters.</p>
              <Link href="/integrations/request-logs" className={ui.btn}>
                Clear filters
              </Link>
            </div>
          ) : (
            <div className={ui.empty}>
              <b>No requests logged</b>
              <p>Inbound CI4 calls appear here.</p>
            </div>
          )
        ) : (
          <>
            <IntegrationRequestLogsTable rows={rows} />
            <div className={ui.pagination}>
              <PaginationBar
                page={page.page}
                totalPages={page.totalPages}
                total={page.total}
                pageSize={page.pageSize}
                hrefForPage={tableHrefFactory('/integrations/request-logs', query)}
              />
            </div>
          </>
        )}
      </section>
      <p className={ui.note}>
        Newest first · latest 200 calls (API limit) · times in {timezone}. Paths are logged without the /api prefix; secrets and lead PII are redacted before they are stored.
      </p>
    </>,
  );
}
