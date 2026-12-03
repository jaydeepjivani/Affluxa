import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, DateTimePicker, PaginationBar, SearchSelect } from '@affluxa/ui';
import type { NotificationLog } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listNotificationLogs } from '@/lib/whatsapp/whatsapp-service';
import { loadAssignmentRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { formatAffiliateDate, formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';
import { formatRate } from '@/lib/format';
import { LOG_OUTCOMES, LOG_SEARCH_KEYS, acceptedRate, outcomeLabel, prettyJson, quickRanges } from '@/lib/whatsapp/notification-log-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { NotificationLogsTable, type LogRow, type RelatedAttempt } from '@/components/notification-logs-table';
import ui from '../clear-ui.module.css';
import styles from '../whatsapp/messaging.module.css';

type Params = {
  q?: string;
  affiliate_id?: string;
  phone?: string;
  event_type?: string;
  status?: string;
  from?: string;
  to?: string;
  page?: string;
  pageSize?: string;
};

type SearchParams = Promise<Params>;
type Ref = { id: string; name: string };

const PAGE_SIZES = [10, 25, 50, 100];

/** Request time on the server (passed down so the screen stays pure). */
function requestTime(): string {
  return new Date().toISOString();
}

export default async function NotificationLogsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  let profile;
  try {
    profile = await requirePermission('notifications.read');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const filters = {
    affiliate_id: params.affiliate_id,
    phone: params.phone,
    event_type: params.event_type,
    from: params.from,
    to: params.to,
    limit: 200,
  };
  const [logs, unfiltered, refs, locale] = await Promise.all([
    // A failed read shows an error state instead of crashing the page; sends keep running.
    listNotificationLogs({ ...filters, status: params.status }).catch(() => null),
    // Same filters without the outcome, only for the tab counts and KPIs.
    params.status ? listNotificationLogs(filters).catch(() => null) : null,
    loadAssignmentRefs().catch(() => null),
    loadAdminLocale(),
  ]);

  return (
    <NotificationLogsScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      now={requestTime()}
      params={params}
      logs={logs ? logs.value : null}
      countLogs={!logs ? null : params.status ? unfiltered?.value ?? null : logs.value}
      affiliates={refs ? refs.affiliates.map(({ id, name }) => ({ id, name })) : []}
    />
  );
}

export function NotificationLogsScreen({
  user,
  brand,
  timezone,
  now,
  params,
  logs,
  countLogs,
  affiliates,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  now: string;
  params: Params;
  /** null when the logs couldn't be loaded. */
  logs: NotificationLog[] | null;
  /** Logs for the same filters without the outcome (tab counts, KPIs); null hides them. */
  countLogs: NotificationLog[] | null;
  affiliates: Ref[];
}) {
  const inSearch = (row: NotificationLog) => matchesQuery(row as unknown as Record<string, unknown>, params.q, LOG_SEARCH_KEYS);
  const filtered = (logs ?? []).filter(inSearch);
  const page = paginateRows(filtered, { page: params.page, pageSize: params.pageSize });
  const query = {
    q: params.q,
    affiliate_id: params.affiliate_id,
    phone: params.phone,
    event_type: params.event_type,
    status: params.status,
    from: params.from,
    to: params.to,
    pageSize: params.pageSize,
  };
  const { status: _omitStatus, ...withoutStatus } = query;
  void _omitStatus;
  const { from: _omitFrom, to: _omitTo, ...withoutRange } = query;
  void _omitFrom;
  void _omitTo;

  const affiliateName = new Map(affiliates.map((a) => [a.id, a.name]));
  const nameOf = (id: string | null) => (id ? affiliateName.get(id) ?? `${id.slice(0, 8)}…` : '—');
  const counted = countLogs ? countLogs.filter(inSearch) : null;
  const count = (outcome: string) => (counted ? (outcome ? counted.filter((r) => r.outcome === outcome).length : counted.length) : null);
  const rate = counted ? acceptedRate(counted.map((r) => r.outcome)) : null;

  const rows: LogRow[] = page.items.map((log) => ({
    id: log.id,
    when: formatAffiliateDateTime(log.created_at, timezone),
    day: formatAffiliateDate(log.created_at, timezone),
    time: formatAffiliateDateTime(log.created_at, timezone).split(', ').pop() ?? '',
    affiliateName: nameOf(log.affiliate_id),
    event_type: log.event_type,
    event_id: log.event_id,
    template_id: log.template_id,
    queue_id: log.queue_id,
    attempt: log.attempt,
    outcome: log.outcome,
    phone: log.phone_redacted,
    error: log.error_message,
    request: prettyJson(log.request_redacted),
    response: prettyJson(log.response_redacted),
  }));
  const related: Record<string, RelatedAttempt[]> = {};
  const pageQueues = new Set(page.items.map((log) => log.queue_id).filter(Boolean));
  for (const log of [...(countLogs ?? logs ?? [])].sort((a, b) => a.attempt - b.attempt || a.created_at.localeCompare(b.created_at))) {
    if (!log.queue_id || !pageQueues.has(log.queue_id)) continue;
    (related[log.queue_id] ??= []).push({
      id: log.id,
      attempt: log.attempt,
      outcome: log.outcome,
      error: log.error_message,
      when: formatAffiliateDateTime(log.created_at, timezone),
    });
  }

  const hasFilters = Boolean(params.q?.trim() || params.affiliate_id || params.phone || params.event_type || params.status || params.from || params.to);
  const eventTypes = [...new Set([...(countLogs ?? logs ?? []).map((l) => l.event_type), ...(params.event_type ? [params.event_type] : [])])];
  const affiliateOptions =
    params.affiliate_id && !affiliateName.has(params.affiliate_id) ? [{ id: params.affiliate_id, name: `${params.affiliate_id.slice(0, 8)}…` }, ...affiliates] : affiliates;
  const pageSize = page.pageSize;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);
  const tabHref = (status: string) => buildTableHref('/notification-logs', withoutStatus, { status: status || undefined });
  const { pageSize: _omitPageSize, ...exportQuery } = query;
  void _omitPageSize;

  return (
    <ClearAdminShell brand={brand} activeHref="/notification-logs" user={user} crumbs={[{ label: 'Messaging' }, { label: 'Notification Logs' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Notification Logs</h1>
            <p className={ui.lede}>Searchable WhatsApp delivery logs with redacted request/response payloads and retry history.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/whatsapp" className={ui.btn}>
              WhatsApp setup
            </Link>
            {logs && filtered.length ? (
              <a
                href={buildTableHref('/api/notification-logs/export', exportQuery)}
                className={ui.btn}
                download="notification-logs.csv"
                title={`${filtered.length} rows, current filters · no phones or payloads`}
              >
                Export CSV
              </a>
            ) : null}
          </div>
        </header>

        {counted ? (
          <div className={ui.kpis}>
            <Link href={tabHref('')} className={`${ui.kpi} ${styles.kpiLink}`}>
              <span>Attempts</span>
              <b>{counted.length}</b>
              <small>{hasFilters ? 'Matching filters' : 'Latest 200'}</small>
            </Link>
            <Link href={tabHref('accepted')} className={`${ui.kpi} ${styles.kpiLink}`}>
              <span>Accepted by provider</span>
              <b>{formatRate(rate)}</b>
              <small>Of send attempts (excl. skipped)</small>
            </Link>
            <Link href={tabHref('failed')} className={`${ui.kpi} ${styles.kpiLink}`}>
              <span>Failed</span>
              <b>{count('failed')}</b>
              <small>Retried with backoff</small>
            </Link>
            <Link href={tabHref('dead_letter')} className={`${ui.kpi} ${styles.kpiLink}`}>
              <span>Dead letters</span>
              <b>{count('dead_letter')}</b>
              <small>Gave up after max attempts</small>
            </Link>
          </div>
        ) : null}

        <section className={ui.card} aria-label="WhatsApp notification logs">
          <div className={ui.toolbar}>
            <nav className={ui.tabs} aria-label="Filter by outcome">
              {[{ value: '', label: 'All' }, ...LOG_OUTCOMES.map((o) => ({ value: o, label: outcomeLabel(o) }))].map((tab) => {
                const n = count(tab.value);
                return (
                  <Link key={tab.value || 'all'} className={ui.tab} href={tabHref(tab.value)} aria-current={(params.status ?? '') === tab.value ? 'page' : undefined}>
                    {tab.label}
                    {n != null ? <span className={ui.tabCount}>{n}</span> : null}
                  </Link>
                );
              })}
            </nav>
            {hasFilters ? (
              <Link href="/notification-logs" className={`${ui.cardLink} ${ui.pushRight}`}>
                Clear filters
              </Link>
            ) : null}
          </div>
          <form method="get" role="search" className={styles.filters}>
            {params.status ? <input type="hidden" name="status" value={params.status} /> : null}
            <label className={styles.box}>
              <span>Search</span>
              <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Affiliate, event, phone, error" />
            </label>
            {affiliateOptions.length ? (
              <label className={styles.box}>
                <span>Affiliate</span>
                <SearchSelect name="affiliate_id" defaultValue={params.affiliate_id ?? ''}>
                  <option value="">All</option>
                  {affiliateOptions.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </SearchSelect>
              </label>
            ) : (
              <label className={styles.box}>
                <span>Affiliate ID</span>
                <input name="affiliate_id" defaultValue={params.affiliate_id ?? ''} placeholder="UUID" />
              </label>
            )}
            <label className={styles.box}>
              <span>Phone</span>
              <input name="phone" className={styles.short} inputMode="numeric" defaultValue={params.phone ?? ''} placeholder="5678" aria-describedby="nl-phone-hint" />
            </label>
            <label className={styles.box}>
              <span>Event</span>
              <input name="event_type" className={styles.mid} list="nl-events" defaultValue={params.event_type ?? ''} placeholder="lead.sold" />
              <datalist id="nl-events">
                {eventTypes.map((e) => (
                  <option key={e} value={e} />
                ))}
              </datalist>
            </label>
            <label className={styles.box}>
              <span>From</span>
              <DateTimePicker bare label="From" name="from" defaultValue={params.from ?? ''} />
            </label>
            <label className={styles.box}>
              <span>To</span>
              <DateTimePicker bare label="To" name="to" defaultValue={params.to ?? ''} />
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
            <span className={styles.ranges} aria-label="Quick ranges">
              {quickRanges(now).map((range) => (
                <Link key={range.label} href={buildTableHref('/notification-logs', withoutRange, { from: range.from })} aria-current={params.from === range.from && !params.to ? 'true' : undefined}>
                  {range.label}
                </Link>
              ))}
            </span>
          </form>
          <span id="nl-phone-hint" className="afx-visually-hidden">
            Last digits of the phone number
          </span>

          {!logs ? (
            <div className={ui.errorBox} role="alert">
              <b>Unable to load notification logs</b>
              <p>Sends keep running; only the log view failed.</p>
              <Link href={buildTableHref('/notification-logs', query)} className={ui.btn} style={{ alignSelf: 'flex-start' }}>
                Retry
              </Link>
            </div>
          ) : page.items.length === 0 ? (
            hasFilters ? (
              <div className={ui.empty}>
                <b>No logs match these filters</b>
                <Link href="/notification-logs" className={ui.btn}>
                  Clear filters
                </Link>
              </div>
            ) : (
              <div className={ui.empty}>
                <b>No notification logs</b>
                <p>Worker attempts and provider callbacks appear here with secrets/PII redacted.</p>
                <Link href="/whatsapp" className={ui.btn}>
                  Check WhatsApp setup
                </Link>
              </div>
            )
          ) : (
            <>
              <NotificationLogsTable rows={rows} related={related} />
              <div className={ui.pagination}>
                <PaginationBar
                  page={page.page}
                  totalPages={page.totalPages}
                  total={page.total}
                  pageSize={page.pageSize}
                  hrefForPage={tableHrefFactory('/notification-logs', query)}
                />
              </div>
            </>
          )}
        </section>
        <p className={ui.note}>Newest first · up to 200 attempts per search. Phones show the last 4 digits only; payloads are stored redacted.</p>
      </div>
    </ClearAdminShell>
  );
}
