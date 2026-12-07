import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import type { PostbackConfig, PostbackLog } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { leadIdsByExternalId } from '@/lib/leads/lead-service';
import { listPostbackConfigs, listPostbackLogs } from '@/lib/postbacks/postback-service';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { PostbackLogsTable, type PostbackLogRow } from '@/components/postback-logs-table';
import ui from '../../clear-ui.module.css';
import styles from '../postbacks.module.css';

type Params = {
  q?: string;
  outcome?: string;
  /** Optional: only attempts for one postback config. */
  config?: string;
  page?: string;
  pageSize?: string;
};

type SearchParams = Promise<Params>;
type LogsResult = Awaited<ReturnType<typeof listPostbackLogs>>;

const PAGE_SIZES = [10, 25, 50, 100];
const OUTCOMES = ['success', 'failed', 'skipped', 'duplicate'] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
const SEARCH_KEYS = ['event_id', 'external_lead_id', 'request_url_redacted', 'idempotency_key', 'outcome'];

export default async function PostbackLogsPage({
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
  // Filter by config in the query so older attempts beyond the newest 500 still show.
  const config = params.config && UUID_RE.test(params.config) ? params.config : undefined;
  const [logs, unfiltered, configs, locale] = await Promise.all([
    listPostbackLogs({ q: params.q, outcome: params.outcome, postback_config_id: config }),
    // Same search without the outcome filter, only for the tab counts.
    params.outcome ? listPostbackLogs({ q: params.q, postback_config_id: config }).catch(() => null) : null,
    listPostbackConfigs().catch(() => null),
    loadAdminLocale(),
  ]);
  const leadIds = await leadIdsByExternalId(
    logs.ok ? logs.value.map((log) => log.external_lead_id).filter((id): id is string => Boolean(id)) : [],
  );

  return (
    <PostbackLogsScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      params={params}
      logs={logs}
      countLogs={params.outcome ? (unfiltered && unfiltered.ok ? unfiltered.value : null) : logs.ok ? logs.value : null}
      configs={configs && configs.ok ? configs.value : []}
      leadIds={Object.fromEntries(leadIds)}
    />
  );
}

export function PostbackLogsScreen({
  user,
  brand,
  timezone,
  params,
  logs,
  countLogs,
  configs,
  leadIds = {},
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  params: Params;
  logs: LogsResult;
  /** Logs for the same search without the outcome filter (tab counts); null hides counts. */
  countLogs: PostbackLog[] | null;
  configs: PostbackConfig[];
  /** Affluxa lead id keyed by CRM external lead id. */
  leadIds?: Record<string, string>;
}) {
  const inScope = (row: PostbackLog) =>
    (!params.config || row.postback_config_id === params.config) &&
    matchesQuery(row as unknown as Record<string, unknown>, params.q, SEARCH_KEYS);
  const filtered = logs.ok ? logs.value.filter(inScope) : [];
  const page = logs.ok ? paginateRows(filtered, { page: params.page, pageSize: params.pageSize }) : null;
  const query = { q: params.q, outcome: params.outcome, config: params.config, pageSize: params.pageSize };
  const { outcome: _omit, ...withoutOutcome } = query;
  void _omit;

  const configName = new Map(configs.map((c) => [c.id, c.name]));
  const counted = countLogs ? countLogs.filter(inScope) : null;
  const countFor = (outcome: string) => (counted ? (outcome ? counted.filter((row) => row.outcome === outcome).length : counted.length) : null);
  const configOptions =
    params.config && !configName.has(params.config) ? [{ id: params.config, name: `${params.config.slice(0, 8)}…` }, ...configs] : configs;
  const hasFilters = Boolean(params.q?.trim() || params.outcome || params.config);
  const pageSize = page?.pageSize ?? 25;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);

  const rows: PostbackLogRow[] = (page?.items ?? []).map((log) => ({
    id: log.id,
    postback_config_id: log.postback_config_id,
    configName: configName.get(log.postback_config_id) ?? `${log.postback_config_id.slice(0, 8)}…`,
    event_id: log.event_id,
    event_type: log.event_type,
    lead_status: log.lead_status ?? null,
    lead_id: log.external_lead_id ? leadIds[log.external_lead_id] ?? null : null,
    external_lead_id: log.external_lead_id,
    attempt: log.attempt,
    idempotency_key: log.idempotency_key,
    request_method: log.request_method,
    request_url_redacted: log.request_url_redacted,
    response_status: log.response_status,
    response_body_redacted: log.response_body_redacted,
    latency_ms: log.latency_ms,
    outcome: log.outcome,
    error_message: log.error_message,
    created: formatAffiliateDateTime(log.created_at, timezone),
  }));

  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/postbacks"
      user={user}
      crumbs={[{ label: 'Traffic' }, { label: 'Postbacks', href: '/postbacks' }, { label: 'Dispatch logs' }]}
    >
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Dispatch logs</h1>
            <p className={ui.lede}>Successful and failed postback attempts with redacted request URLs.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/postbacks" className={ui.btn}>
              Configured postbacks
            </Link>
            <Link href="/postbacks/dispatch" className={ui.btnPrimary}>
              Manual dispatch
            </Link>
          </div>
        </header>

        <section className={ui.card} aria-label="Postback logs">
          <div className={ui.toolbar}>
            <nav className={ui.tabs} aria-label="Filter by outcome">
              {[{ value: '', label: 'All' }, ...OUTCOMES.map((o) => ({ value: o, label: cap(o) }))].map((tab) => {
                const count = countFor(tab.value);
                return (
                  <Link
                    key={tab.value || 'all'}
                    className={ui.tab}
                    href={buildTableHref('/postbacks/logs', withoutOutcome, { outcome: tab.value || undefined })}
                    aria-current={(params.outcome ?? '') === tab.value ? 'page' : undefined}
                  >
                    {tab.label}
                    {count != null ? <span className={ui.tabCount}>{count}</span> : null}
                  </Link>
                );
              })}
            </nav>
            {hasFilters ? (
              <Link href="/postbacks/logs" className={`${ui.cardLink} ${ui.pushRight}`}>
                Clear filters
              </Link>
            ) : null}
          </div>
          <form method="get" role="search" className={styles.filters}>
            {params.outcome ? <input type="hidden" name="outcome" value={params.outcome} /> : null}
            <label className={styles.box}>
              <span>Search</span>
              <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Event id, lead id, URL" />
            </label>
            <label className={styles.box}>
              <span>Postback</span>
              <SearchSelect name="config" defaultValue={params.config ?? ''}>
                <option value="">All</option>
                {configOptions.map((config) => (
                  <option key={config.id} value={config.id}>
                    {config.name}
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

          {!logs.ok ? (
            <div className={ui.errorBox} role="alert">
              <b>Unable to load logs</b>
              <p>{logs.error}</p>
            </div>
          ) : !page || page.items.length === 0 ? (
            <div className={ui.empty}>
              <b>No dispatch logs</b>
              <p>{hasFilters ? 'No attempts match these filters.' : 'Successful and failed attempts appear here.'}</p>
              {hasFilters ? (
                <Link href="/postbacks/logs" className={ui.btn}>
                  Clear filters
                </Link>
              ) : null}
            </div>
          ) : (
            <>
              <PostbackLogsTable rows={rows} />
              <div className={ui.pagination}>
                <PaginationBar
                  page={page.page}
                  totalPages={page.totalPages}
                  total={page.total}
                  pageSize={page.pageSize}
                  hrefForPage={tableHrefFactory('/postbacks/logs', query)}
                />
              </div>
            </>
          )}
        </section>
        <p className={ui.note}>Request URLs and response bodies are stored redacted. Secret headers are never logged.</p>
      </div>
    </ClearAdminShell>
  );
}
