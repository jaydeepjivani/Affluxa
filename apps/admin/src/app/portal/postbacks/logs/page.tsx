import Link from 'next/link';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import type { PostbackConfig, PostbackLog } from '@affluxa/shared';
import { listAffiliatePostbackLogs, listAffiliatePostbacks } from '@/lib/affiliate-portal/portal-service';
import { formatAffiliateDateTime } from '@/lib/affiliates/affiliate-view';
import { paginateRows, tableHrefFactory } from '@/lib/table-query';
import {
  PORTAL_EVENTS,
  PORTAL_LOG_PAGE_SIZE,
  PORTAL_LOG_PAGE_SIZES,
  PORTAL_OUTCOME_TABS,
  POSTBACKS_LOGS_PATH,
  POSTBACKS_NEW_PATH,
  POSTBACKS_PATH,
  filterPortalLogs,
  matchesOutcome,
  portalErrorText,
  portalLogKpis,
  toPortalLogRow,
} from '@/lib/affiliate-portal/postbacks-view';
import { PortalShell } from '@/components/portal-shell';
import { PortalPostbackLogs } from '@/components/portal-postback-logs';
import ui from '../../../clear-ui.module.css';
import styles from '../portal-postbacks.module.css';
import { loadPostbacksPage, type PostbacksShell } from '../load';

export type PortalPostbackLogsParams = {
  outcome?: string;
  /** postback_config_id */
  config?: string;
  /** event_type */
  event?: string;
  q?: string;
  page?: string;
  pageSize?: string;
};

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export default async function PortalPostbackLogsPage({ searchParams }: { searchParams: Promise<PortalPostbackLogsParams> }) {
  const { shell, affiliateId, timezone } = await loadPostbacksPage('affiliate.postbacks.read', POSTBACKS_LOGS_PATH, 'Delivery logs');
  const [params, configs, logs] = await Promise.all([
    searchParams,
    listAffiliatePostbacks(affiliateId),
    listAffiliatePostbackLogs(affiliateId),
  ]);
  return <PortalPostbackLogsScreen shell={shell} params={params} timezone={timezone} configs={configs} logs={logs} />;
}

/** Every delivery attempt for the affiliate's own endpoints. All filtering is server-side via the query string. */
export function PortalPostbackLogsScreen({
  shell,
  params,
  timezone,
  configs,
  logs,
}: {
  shell: PostbacksShell;
  params: PortalPostbackLogsParams;
  timezone: string;
  /** Own endpoints (names + endpoint filter). */
  configs: Result<PostbackConfig[]>;
  /** Newest first, already filtered to this affiliate and redacted by the service. */
  logs: Result<PostbackLog[]>;
}) {
  const allConfigs = configs.ok ? configs.value : [];
  const allLogs = logs.ok ? logs.value : [];
  const configName = new Map(allConfigs.map((c) => [c.id, c.name]));

  const outcome = PORTAL_OUTCOME_TABS.some((tab) => tab.value && tab.value === params.outcome) ? params.outcome : undefined;
  const event = PORTAL_EVENTS.some((row) => row.event === params.event) ? params.event : undefined;
  const config = params.config?.trim() || undefined;
  const q = params.q?.trim() || undefined;

  const base = filterPortalLogs(allLogs, { config, event, q });
  const filtered = base.filter((log) => matchesOutcome(log, outcome));
  const page = paginateRows(filtered, { page: params.page, pageSize: params.pageSize ?? String(PORTAL_LOG_PAGE_SIZE) });
  const pageSizes: number[] = (PORTAL_LOG_PAGE_SIZES as readonly number[]).includes(page.pageSize)
    ? [...PORTAL_LOG_PAGE_SIZES]
    : [...PORTAL_LOG_PAGE_SIZES, page.pageSize].sort((a, b) => a - b);
  const kpis = portalLogKpis(base);

  const query = { outcome, config, event, q, pageSize: params.pageSize };
  const { outcome: _omit, ...withoutOutcome } = query;
  void _omit;
  const hasFilters = Boolean(outcome || config || event || q);
  const configOptions = allConfigs.map((c) => ({ id: c.id, name: c.name }));
  if (config && !configName.has(config)) configOptions.push({ id: config, name: 'Removed endpoint' });

  const rows = page.items.map((log) =>
    toPortalLogRow(
      log,
      configName.get(log.postback_config_id) ?? (configs.ok ? 'Removed endpoint' : 'Endpoint'),
      formatAffiliateDateTime(log.created_at, timezone),
    ),
  );
  const retryHref = buildTableHref(POSTBACKS_LOGS_PATH, query);

  return (
    <PortalShell activeHref={POSTBACKS_PATH} user={shell.user} company={shell.company} brand={shell.brand} greeting={shell.greeting}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <Link href={POSTBACKS_PATH} className={`${ui.back} ${ui.muted}`}>
              ← Back to postbacks
            </Link>
            <h1 className={ui.title}>Delivery logs</h1>
            <p className={ui.lede}>Every postback attempt for your endpoints, newest first. Open a row to see the request and your server’s reply.</p>
          </div>
          {configs.ok ? (
            <div className={ui.headerActions}>
              <Link href={POSTBACKS_NEW_PATH} className={ui.btn}>
                + Add endpoint
              </Link>
            </div>
          ) : null}
        </header>

        {!logs.ok ? (
          <div className={ui.errorBox} role="alert">
            <b>Delivery logs unavailable</b>
            <p>Your endpoints are fine — only the logs couldn’t be loaded.</p>
            <p className={ui.sub}>{portalErrorText(logs.error)}</p>
            <Link href={retryHref} className={ui.btn} style={{ alignSelf: 'flex-start' }}>
              Retry
            </Link>
          </div>
        ) : (
          <>
            <div className={ui.kpis}>
              <div className={ui.kpi}>
                <span>Attempts</span>
                <b>{kpis.attempts}</b>
              </div>
              <div className={ui.kpi}>
                <span>Delivered</span>
                <b className={styles.ok}>{kpis.delivered}</b>
              </div>
              <div className={ui.kpi}>
                <span>Failed</span>
                <b className={kpis.failed ? styles.bad : undefined}>{kpis.failed}</b>
              </div>
              <div className={ui.kpi}>
                <span>Not sent</span>
                <b className={styles.mutedText}>{kpis.notSent}</b>
              </div>
            </div>

            <section className={ui.card} aria-label="Delivery logs">
              <div className={ui.toolbar}>
                <nav className={ui.tabs} aria-label="Filter by outcome">
                  {PORTAL_OUTCOME_TABS.map((tab) => (
                    <Link
                      key={tab.value || 'all'}
                      className={ui.tab}
                      href={buildTableHref(POSTBACKS_LOGS_PATH, withoutOutcome, { outcome: tab.value || undefined })}
                      aria-current={(outcome ?? '') === tab.value ? 'page' : undefined}
                    >
                      {tab.label}
                      <span className={ui.tabCount}>{base.filter((log) => matchesOutcome(log, tab.value)).length}</span>
                    </Link>
                  ))}
                </nav>
                {hasFilters ? (
                  <Link href={POSTBACKS_LOGS_PATH} className={`${ui.cardLink} ${ui.pushRight}`}>
                    Clear filters
                  </Link>
                ) : null}
              </div>

              <form method="get" action={POSTBACKS_LOGS_PATH} role="search" className={styles.filters}>
                {outcome ? <input type="hidden" name="outcome" value={outcome} /> : null}
                <label className={styles.filterBox}>
                  <span>Endpoint</span>
                  <SearchSelect name="config" defaultValue={config ?? ''}>
                    <option value="">All endpoints</option>
                    {configOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </SearchSelect>
                </label>
                <label className={styles.filterBox}>
                  <span>Event</span>
                  <SearchSelect name="event" defaultValue={event ?? ''}>
                    <option value="">All events</option>
                    {PORTAL_EVENTS.map((row) => (
                      <option key={row.event} value={row.event}>
                        {row.label}
                      </option>
                    ))}
                  </SearchSelect>
                </label>
                <label className={`${styles.filterBox} ${styles.filterSearch}`}>
                  <span>Search</span>
                  <input type="search" name="q" defaultValue={q ?? ''} placeholder="Event ID, URL or HTTP code" />
                </label>
                <label>
                  <span className="afx-visually-hidden">Rows per page</span>
                  <SearchSelect name="pageSize" defaultValue={String(page.pageSize)} className={ui.pageSize}>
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

              {allLogs.length === 0 ? (
                <div className={ui.emptySm}>
                  <b>No deliveries yet</b>
                  <p>Once one of your leads is accepted or sold, each postback attempt shows up here.</p>
                </div>
              ) : rows.length === 0 ? (
                <div className={ui.emptySm}>
                  <b>No attempts with this result</b>
                  <p>
                    <Link href={POSTBACKS_LOGS_PATH} className={ui.cardLink}>
                      Show all attempts
                    </Link>
                  </p>
                </div>
              ) : (
                <>
                  <PortalPostbackLogs rows={rows} />
                  <div className={ui.pagination}>
                    <PaginationBar
                      page={page.page}
                      totalPages={page.totalPages}
                      total={page.total}
                      pageSize={page.pageSize}
                      hrefForPage={tableHrefFactory(POSTBACKS_LOGS_PATH, query)}
                    />
                  </div>
                </>
              )}
              <p className={ui.note}>Request URLs and replies are stored redacted — secret-like values show as [REDACTED]. Secrets are never shown.</p>
            </section>
          </>
        )}
      </div>
    </PortalShell>
  );
}
