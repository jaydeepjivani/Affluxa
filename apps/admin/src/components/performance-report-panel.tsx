import Link from 'next/link';
import { buildTableHref, DateTimePicker, PaginationBar, SearchSelect } from '@affluxa/ui';
import type { PerformanceReport } from '@/lib/analytics/analytics-service';
import {
  dateTimeLocalInZone,
  emptyMonthPerformance,
  filterPerformanceGroups,
  isSubidField,
  PERFORMANCE_BREAKDOWNS,
  reasonRows,
  sellRate,
  SUBID_FIELDS,
  sumMetrics,
  type PerformanceBreakdown,
  type PerformanceMetrics,
  type SubidField,
} from '@/lib/analytics/performance-report';
import { formatCount, formatMoney, formatRate } from '@/lib/format';
import { paginateRows, tableHrefFactory } from '@/lib/table-query';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/reports/reports.module.css';

type Params = {
  period?: string;
  breakdown?: string;
  sub?: string;
  q?: string;
  from?: string;
  to?: string;
  page?: string;
  pageSize?: string;
  campaign_id?: string;
  affiliate_id?: string;
  destination_id?: string;
  company?: string;
};

type ReportResult = { ok: true; value: PerformanceReport } | { ok: false; error: string };

const PAGE_SIZES = [10, 25, 50, 100];

const BREAKDOWN_LABEL: Record<PerformanceBreakdown, string> = {
  campaign: 'Campaign',
  affiliate: 'Affiliate',
  rotator: 'Rotator',
  subid: 'Subid',
  lp_url: 'Landing URL',
};

const SUBID_LABEL: Record<SubidField, string> = {
  subid1: 'Subid 1',
  subid2: 'Subid 2',
  subid3: 'Subid 3',
};

const COLUMNS = [
  ['clicks', 'Visits (clicks)'],
  ['leads', 'Total sent'],
  ['accepted', 'Total accepted'],
  ['filtered', 'Filtered'],
  ['sold', 'Total sold'],
  ['sell_rate', 'Sell rate (%)'],
  ['payout', 'Total payout'],
] as const;

type ColumnKey = (typeof COLUMNS)[number][0];

const REASON_COLORS = ['var(--p-bad)', 'var(--p-warn)', 'var(--p-acc)', '#0f766e', '#7c3aed', '#0369a1', '#c2410c', '#be185d', '#4d7c0f', '#475569'];

const BUYER_MISMATCH_REASONS = [
  "Error: ping_response_condition `key_equal_with` doesn't match!!",
  "Error: post_response_condition `key_equal_with` doesn't match!!",
] as const;

export function PerformancePanel({
  report,
  params,
  timezone,
  now,
  showCompany = false,
}: {
  report: ReportResult;
  params: Params;
  timezone: string;
  now: string;
  /** Admin and super admin see the manager company under each affiliate. */
  showCompany?: boolean;
}) {
  const breakdown = report.ok ? report.value.breakdown : params.breakdown && (PERFORMANCE_BREAKDOWNS as readonly string[]).includes(params.breakdown) ? (params.breakdown as PerformanceBreakdown) : 'campaign';
  const subField: SubidField = isSubidField(params.sub) ? params.sub : 'subid2';
  const query = {
    tab: 'performance',
    period: params.period,
    breakdown,
    sub: breakdown === 'subid' ? subField : params.sub,
    q: params.q,
    from: params.from,
    to: params.to,
    pageSize: params.pageSize,
    campaign_id: params.campaign_id,
    affiliate_id: params.affiliate_id,
    destination_id: params.destination_id,
    company: showCompany ? params.company : undefined,
  };
  const { from: _from, to: _to, ...withoutRange } = query;
  void _from;
  void _to;
  const filters = report.ok && report.value.filters ? report.value.filters : { campaigns: [], affiliates: [], rotators: [], companies: [] };
  const company = showCompany ? params.company?.trim() ?? '' : '';
  const companyOptions = !company || filters.companies.includes(company) ? filters.companies : [...filters.companies, company].sort((a, b) => a.localeCompare(b));
  const hasFilters = Boolean(params.q?.trim() || params.from || params.to || params.campaign_id || params.affiliate_id || params.destination_id || company);
  const filtered = report.ok ? filterPerformanceGroups(report.value.groups, params.q) : [];
  const totals = sumMetrics(filtered.map((group) => group.metrics));
  const page = paginateRows(filtered, { page: params.page, pageSize: params.pageSize });
  const pageSize = page.pageSize;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);
  const currency = report.ok ? report.value.currency : 'USD';
  const ranges = quickRanges(now, timezone);
  const monthNow = new Date(now);
  const month = report.ok && report.value.month ? report.value.month : emptyMonthPerformance(Number.isNaN(monthNow.getTime()) ? new Date() : monthNow, timezone);

  return (
    <>
      <div className={ui.kpis}>
        <div className={ui.kpi}>
          <span>Visits (clicks)</span>
          <b>{formatCount(totals.clicks)}</b>
          <small>{hasFilters ? 'Matching filters' : 'In this range'}</small>
        </div>
        <div className={ui.kpi}>
          <span>Total sent</span>
          <b>{formatCount(totals.leads)}</b>
          <small>{formatCount(totals.accepted)} total accepted</small>
        </div>
        <div className={ui.kpi}>
          <span>Filtered</span>
          <b>{formatCount(totals.filtered)}</b>
          <small>Except accepted and sold</small>
        </div>
        <div className={ui.kpi}>
          <span>Total sold</span>
          <b>{formatCount(totals.sold)}</b>
          <small>Sell rate {formatRate(sellRate(totals))}</small>
        </div>
      </div>

      {report.ok ? <FilteredReasonsCard metrics={totals} truncated={report.value.truncated} /> : null}

      <section className={ui.card} aria-labelledby="rep-month">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="rep-month">
            {month.label}
          </h2>
          <span className={ui.cardNote}>Each day of this month</span>
        </div>
        <div className={ui.tableWrap}>
          <table className={`${ui.table} ${styles.perfTable}`}>
            <caption className="afx-visually-hidden">Performance by day for {month.label}</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                {COLUMNS.map(([key, label]) => (
                  <th key={key} scope="col" className={ui.num}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {month.days.map((day) => (
                <tr key={day.date}>
                  <th scope="row">{day.label}</th>
                  <MetricCells metrics={day.metrics} currency={currency} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={ui.note}>
          Counts for {month.label} only. Campaign, affiliate and destination filters apply. The period and from / to fields apply to the breakdown below.
          {month.truncated ? ' This month was capped at 50,000 clicks or leads.' : ''}
        </p>
      </section>

      <section className={ui.card} aria-labelledby="rep-performance">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="rep-performance">
            {breakdown === 'subid' ? SUBID_LABEL[subField] : BREAKDOWN_LABEL[breakdown]} performance
          </h2>
        </div>
        <div className={ui.toolbar}>
          <nav className={ui.tabs} aria-label="Group performance by">
            {PERFORMANCE_BREAKDOWNS.map((id) => (
              <a key={id} className={ui.tab} href={buildTableHref('/reports', query, { breakdown: id })} aria-current={breakdown === id ? 'page' : undefined}>
                {BREAKDOWN_LABEL[id]}
              </a>
            ))}
          </nav>
          {hasFilters ? (
            <Link href={buildTableHref('/reports', { tab: 'performance', period: params.period })} className={`${ui.cardLink} ${ui.pushRight}`}>
              Clear filters
            </Link>
          ) : null}
        </div>
        <form method="get" role="search" className={styles.filters}>
          <input type="hidden" name="tab" value="performance" />
          <input type="hidden" name="breakdown" value={breakdown} />
          {breakdown === 'subid' ? <input type="hidden" name="sub" value={subField} /> : null}
          {params.period ? <input type="hidden" name="period" value={params.period} /> : null}
          {company && breakdown !== 'affiliate' ? <input type="hidden" name="company" value={company} /> : null}
          <label className={styles.box}>
            <span>Search</span>
            <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Name, subid or URL" />
          </label>
          <label className={styles.box}>
            <span>Campaign</span>
            <SearchSelect name="campaign_id" defaultValue={params.campaign_id ?? ''} aria-label="Campaign">
              <option value="">All</option>
              {filters.campaigns.map((campaign) => (
                <option key={campaign.id} value={campaign.id}>
                  {campaign.label}
                </option>
              ))}
            </SearchSelect>
          </label>
          {showCompany && breakdown === 'affiliate' ? (
            <label className={styles.box}>
              <span>Company</span>
              <SearchSelect name="company" defaultValue={company} aria-label="Company">
                <option value="">All</option>
                {companyOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </SearchSelect>
            </label>
          ) : null}
          <label className={styles.box}>
            <span>Affiliate</span>
            <SearchSelect name="affiliate_id" defaultValue={params.affiliate_id ?? ''} aria-label="Affiliate">
              <option value="">All</option>
              {filters.affiliates.map((affiliate) => (
                <option key={affiliate.id} value={affiliate.id}>
                  {affiliate.label}
                </option>
              ))}
            </SearchSelect>
          </label>
          <label className={styles.box}>
            <span>Destination</span>
            <SearchSelect name="destination_id" defaultValue={params.destination_id ?? ''} aria-label="Destination">
              <option value="">All</option>
              {filters.rotators.map((rotator) => (
                <optgroup key={rotator.id} label={rotator.label}>
                  {rotator.destinations.map((destination) => (
                    <option key={destination.id} value={destination.id}>
                      {destination.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </SearchSelect>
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
            {ranges.map((range) => (
              <a key={range.label} href={buildTableHref('/reports', withoutRange, { from: range.from })} aria-current={params.from === range.from && !params.to ? 'true' : undefined}>
                {range.label}
              </a>
            ))}
          </span>
          {breakdown === 'subid' ? (
            <nav className={styles.subids} aria-label="Group by subid">
              {SUBID_FIELDS.map((field) => (
                <a key={field} href={buildTableHref('/reports', query, { sub: field })} aria-current={subField === field ? 'true' : undefined}>
                  {SUBID_LABEL[field]}
                </a>
              ))}
            </nav>
          ) : null}
        </form>

        {!report.ok ? (
          <div className={ui.errorBox} role="alert">
            <b>Performance report failed</b>
            <p>{report.error}</p>
          </div>
        ) : page.items.length === 0 ? (
          <div className={ui.empty}>
            <b>{hasFilters ? 'No rows match these filters' : 'No visits or leads in this range'}</b>
            <p>
              {hasFilters
                ? 'Try another name, or widen the from / to range.'
                : 'Counts appear after rotator clicks and synchronized leads fall inside the selected period.'}
            </p>
            {hasFilters ? (
              <Link href={buildTableHref('/reports', { tab: 'performance', period: params.period })} className={ui.btn}>
                Clear filters
              </Link>
            ) : null}
          </div>
        ) : (
          <>
            <div className={ui.tableWrap}>
              <table className={`${ui.table} ${styles.perfTable}`}>
                <caption className="afx-visually-hidden">Performance by {BREAKDOWN_LABEL[breakdown]}</caption>
                <thead>
                  <tr>
                    <th scope="col">{breakdown === 'subid' ? SUBID_LABEL[subField] : BREAKDOWN_LABEL[breakdown]}</th>
                    {COLUMNS.map(([key, label]) => (
                      <th key={key} scope="col" className={ui.num}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {page.items.map((group) => (
                    <GroupRows
                      key={group.key || 'unassigned'}
                      group={{ ...group, detail: showCompany && breakdown === 'affiliate' ? group.detail : undefined }}
                      currency={currency}
                      nested={breakdown === 'rotator'}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <div className={ui.pagination}>
              <PaginationBar page={page.page} totalPages={page.totalPages} total={page.total} pageSize={page.pageSize} hrefForPage={tableHrefFactory('/reports', query)} />
            </div>
          </>
        )}
        <p className={ui.note}>
          Total accepted includes sold leads. Filtered counts every other lead. Sell rate is sold divided by total sent. Landing URLs omit the query string and keep a /#/ path when the link has one. The address is the click redirect, then the landing page URL. A page label is not shown.
          {breakdown === 'rotator' ? ' Page length counts rotators, and each destination stays on that row.' : ''}
          {report.ok && report.value.range === 'custom' ? ' From / to replaces the period above.' : ' Leave from / to empty to use the period above.'}
          {report.ok && report.value.truncated ? ' This range was capped at 50,000 clicks or leads.' : ''}
        </p>
      </section>
    </>
  );
}

function GroupRows({
  group,
  currency,
  nested,
}: {
  group: { key: string; label: string; detail?: string; metrics: ReturnType<typeof sumMetrics>; children: Array<{ key: string; label: string; metrics: ReturnType<typeof sumMetrics> }> };
  currency: string;
  nested: boolean;
}) {
  return (
    <>
      <tr>
        <th scope="row">
          {group.detail ? (
            <span className={styles.entityName}>
              {group.label}
              <span className={styles.entityMeta}>{group.detail}</span>
            </span>
          ) : (
            group.label
          )}
        </th>
        <MetricCells metrics={group.metrics} currency={currency} />
      </tr>
      {nested
        ? group.children.map((child) => (
            <tr key={`${group.key}:${child.key || 'none'}`} className={styles.destRow}>
              <th scope="row">
                <span className={styles.destName}>{child.label}</span>
              </th>
              <MetricCells metrics={child.metrics} currency={currency} />
            </tr>
          ))
        : null}
    </>
  );
}

function MetricCells({ metrics, currency }: { metrics: PerformanceMetrics; currency: string }) {
  return (
    <>
      {COLUMNS.map(([key]) => (
        <td key={key} className={ui.num}>
          {metricCell(key, metrics, currency)}
        </td>
      ))}
    </>
  );
}

function metricCell(key: ColumnKey, metrics: PerformanceMetrics, currency: string): string {
  switch (key) {
    case 'payout':
      return formatMoney(metrics.payout, currency);
    case 'sell_rate':
      return formatRate(sellRate(metrics));
    default:
      return formatCount(metrics[key]);
  }
}

function FilteredReasonsCard({ metrics, truncated }: { metrics: PerformanceMetrics; truncated: boolean }) {
  const rows = reasonRows(metrics.reasons);
  const total = metrics.filtered;
  const summary = rows.map((row) => `${row.reason} ${formatCount(row.count)}`).join(', ');
  return (
    <section className={ui.card} aria-labelledby="rep-filtered">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="rep-filtered">
          Filtered leads
        </h2>
        <span className={ui.cardNote}>Reason recorded on each lead</span>
      </div>
      {total === 0 ? (
        <div className={ui.empty}>
          <b>No filtered leads in this range</b>
          <p>Reasons appear when a lead is not accepted and not sold.</p>
        </div>
      ) : (
        <div className={styles.reasonCard}>
          <div
            className={styles.donut}
            style={{ background: donutBackground(rows, total) }}
            role="img"
            aria-label={summary || 'Filtered leads by reason'}
          >
            <div className={styles.donutHole} aria-hidden="true">
              <b>{formatCount(total)}</b>
              <span>Filtered</span>
            </div>
          </div>
          <ul className={styles.reasonList}>
            {rows.map((row, index) => (
              <li key={row.reason}>
                <span className={styles.swatch} style={{ background: REASON_COLORS[index % REASON_COLORS.length] }} aria-hidden="true" />
                <span>{row.reason}</span>
                <b>{formatCount(row.count)}</b>
                <span className={ui.sub}>{formatRate(total ? row.count / total : null)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className={ui.note}>
        Each lead is counted once, using the reason stored on the lead. A blank reason is shown as “No reason recorded”.
        {truncated ? ' This range was capped at 50,000 clicks or leads.' : ''}
      </p>
      <div className={styles.reasonLegend}>
        <p>These recorded reasons mean the lead does not match the buyer’s requirements.</p>
        <ul>
          {BUYER_MISMATCH_REASONS.map((reason) => (
            <li key={reason}>
              <code>{reason}</code>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function donutBackground(rows: ReadonlyArray<{ count: number }>, total: number): string {
  if (!total) return 'var(--p-line)';
  let cursor = 0;
  const stops = rows.map((row, index) => {
    const start = cursor;
    cursor += (row.count / total) * 100;
    const color = REASON_COLORS[index % REASON_COLORS.length];
    return `${color} ${start}% ${cursor}%`;
  });
  return `conic-gradient(${stops.join(', ')})`;
}

function quickRanges(nowIso: string, timeZone: string): Array<{ label: string; from: string }> {
  const now = Date.parse(nowIso);
  const fromHours = (hours: number) => dateTimeLocalInZone(new Date(now - hours * 3_600_000).toISOString(), timeZone);
  return [
    { label: '24h', from: fromHours(24) },
    { label: '7 days', from: fromHours(24 * 7) },
    { label: '30 days', from: fromHours(24 * 30) },
  ];
}
