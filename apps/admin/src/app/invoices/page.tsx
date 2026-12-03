import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import type { AffiliateInvoiceSummary } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listAdminInvoices } from '@/lib/finance/finance-service';
import { loadAssignmentRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { formatAffiliateDate, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';
import { formatMoney } from '@/lib/format';
import { INVOICE_FILTER_STATUSES, INVOICE_STATUS_TONE, PAYMENT_STATUS_TONE, periodLabel, recentMonths, statusLabel, sumByCurrency } from '@/lib/finance/finance-view';
import { timezoneOptions } from '@/lib/rotators/rotator-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { InvoiceGenerate } from '@/components/invoice-generate';
import { generateInvoicesAction, previewInvoicesAction } from './actions';
import ui from '../clear-ui.module.css';
import styles from './finance.module.css';

type Params = {
  q?: string;
  affiliate_id?: string;
  invoice_status?: string;
  /** Optional: YYYY-MM period filter (additive). */
  period?: string;
  page?: string;
  pageSize?: string;
  error?: string;
  generated?: string;
  skipped?: string;
};

type SearchParams = Promise<Params>;
type ListResult = Awaited<ReturnType<typeof listAdminInvoices>>;
type Ref = { id: string; name: string };

const PAGE_SIZES = [10, 25, 50, 100];
const SEARCH_KEYS = ['invoice_reference', 'affiliate_id', 'invoice_status', 'payment_status', 'currency'];

/** Request time on the server (passed down so the screen stays pure). */
function requestTime(): string {
  return new Date().toISOString();
}

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  let profile;
  try {
    profile = await requirePermission('invoices.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const [result, unfiltered, refs, locale] = await Promise.all([
    listAdminInvoices({ affiliate_id: params.affiliate_id, invoice_status: params.invoice_status }),
    // Same affiliate filter without the status, only for tab counts and KPIs.
    params.invoice_status ? listAdminInvoices({ affiliate_id: params.affiliate_id }).catch(() => null) : null,
    loadAssignmentRefs().catch(() => null),
    loadAdminLocale(),
  ]);

  return (
    <InvoicesListScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      now={requestTime()}
      params={params}
      result={result}
      countRows={params.invoice_status ? (unfiltered && unfiltered.ok ? unfiltered.value : null) : result.ok ? result.value : null}
      affiliates={refs ? refs.affiliates.map(({ id, name }) => ({ id, name })) : []}
      timezones={timezoneOptions()}
      actions={{ generate: generateInvoicesAction, preview: previewInvoicesAction }}
    />
  );
}

export function InvoicesListScreen({
  user,
  brand,
  timezone,
  now,
  params,
  result,
  countRows,
  affiliates,
  timezones,
  actions,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  now: string;
  params: Params;
  result: ListResult;
  /** Invoices for the same affiliate filter without the status (tab counts, KPIs); null hides them. */
  countRows: AffiliateInvoiceSummary[] | null;
  affiliates: Ref[];
  timezones: string[];
  actions: { generate: (formData: FormData) => Promise<void>; preview: Parameters<typeof InvoiceGenerate>[0]['previewAction'] };
}) {
  const affiliateName = new Map(affiliates.map((a) => [a.id, a.name]));
  const nameOf = (id: string) => affiliateName.get(id) ?? `${id.slice(0, 8)}…`;
  const inScope = (row: AffiliateInvoiceSummary) =>
    (!params.period || row.period_start.startsWith(params.period)) &&
    matchesQuery({ ...row, affiliate_name: affiliateName.get(row.affiliate_id) } as unknown as Record<string, unknown>, params.q, [...SEARCH_KEYS, 'affiliate_name']);
  const filtered = result.ok ? result.value.filter(inScope) : [];
  const page = result.ok ? paginateRows(filtered, { page: params.page, pageSize: params.pageSize }) : null;
  const query = { q: params.q, affiliate_id: params.affiliate_id, invoice_status: params.invoice_status, period: params.period, pageSize: params.pageSize };
  const { invoice_status: _omitStatus, ...withoutStatus } = query;
  void _omitStatus;
  const { period: _omitPeriod, ...withoutPeriod } = query;
  void _omitPeriod;

  const counted = countRows ? countRows.filter(inScope) : null;
  const count = (status: string) => (counted ? (status ? counted.filter((r) => r.invoice_status === status).length : counted.length) : null);
  const money = (rows: AffiliateInvoiceSummary[], approved = false) =>
    sumByCurrency(rows.map((r) => ({ amount: approved ? r.approved_amount ?? r.amount : r.amount, currency: r.currency })), formatMoney);
  const periods = [...new Set((countRows ?? (result.ok ? result.value : [])).map((r) => r.period_start.slice(0, 7)))].sort().reverse().slice(0, 4);
  if (params.period && !periods.includes(params.period)) periods.unshift(params.period);

  const months = recentMonths(now, 4).map((m, index) => ({ ...m, open: index === 0 }));
  const hasFilters = Boolean(params.q?.trim() || params.affiliate_id || params.invoice_status || params.period);
  const affiliateOptions =
    params.affiliate_id && !affiliateName.has(params.affiliate_id) ? [{ id: params.affiliate_id, name: `${params.affiliate_id.slice(0, 8)}…` }, ...affiliates] : affiliates;
  const pageSize = page?.pageSize ?? 25;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);
  const statusHref = (status: string) => buildTableHref('/invoices', withoutStatus, { invoice_status: status || undefined });

  return (
    <ClearAdminShell brand={brand} activeHref="/invoices" user={user} crumbs={[{ label: 'Finance' }, { label: 'Invoices' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Invoices</h1>
            <p className={ui.lede}>Generate monthly settlement statements from the payout ledger, review uploads and approve payouts.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/payments" className={ui.btn}>
              Payments
            </Link>
            <InvoiceGenerate action={actions.generate} previewAction={actions.preview} months={months} affiliates={affiliates} timezones={timezones} />
          </div>
        </header>

        {params.error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Couldn&apos;t complete that</b>
            <span>{params.error}</span>
          </div>
        ) : null}
        {params.generated != null ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            Generated {params.generated} invoice(s); skipped {params.skipped ?? 0} duplicate period(s).
          </p>
        ) : null}

        {counted ? (
          <div className={ui.kpis}>
            <Link href={statusHref('awaiting_upload')} className={`${ui.kpi} ${styles.kpiLink}`}>
              <span>Awaiting upload</span>
              <b>{count('awaiting_upload')}</b>
              <small>{money(counted.filter((r) => r.invoice_status === 'awaiting_upload'))}</small>
            </Link>
            <div className={ui.kpi}>
              <span>To review</span>
              <b>{(count('uploaded') ?? 0) + (count('under_review') ?? 0)}</b>
              <small>
                {count('uploaded')} uploaded · {count('under_review')} under review
              </small>
            </div>
            <Link href={statusHref('approved')} className={`${ui.kpi} ${styles.kpiLink}`}>
              <span>Approved, unpaid</span>
              <b>{count('approved')}</b>
              <small>{money(counted.filter((r) => r.invoice_status === 'approved'), true)}</small>
            </Link>
            <Link href={statusHref('paid')} className={`${ui.kpi} ${styles.kpiLink}`}>
              <span>Paid</span>
              <b>{count('paid')}</b>
              <small>{money(counted.filter((r) => r.invoice_status === 'paid'), true)}</small>
            </Link>
          </div>
        ) : null}

        <section className={ui.card} aria-label="Settlement invoices">
          <div className={ui.toolbar}>
            <nav className={ui.tabs} aria-label="Filter by status">
              {[{ value: '', label: 'All' }, ...INVOICE_FILTER_STATUSES.map((s) => ({ value: s, label: statusLabel(s) }))].map((tab) => {
                const n = count(tab.value);
                return (
                  <Link key={tab.value || 'all'} className={ui.tab} href={statusHref(tab.value)} aria-current={(params.invoice_status ?? '') === tab.value ? 'page' : undefined}>
                    {tab.label}
                    {n != null ? <span className={ui.tabCount}>{n}</span> : null}
                  </Link>
                );
              })}
            </nav>
            {hasFilters ? (
              <Link href="/invoices" className={`${ui.cardLink} ${ui.pushRight}`}>
                Clear filters
              </Link>
            ) : null}
          </div>
          <form method="get" role="search" className={styles.filters}>
            {params.invoice_status ? <input type="hidden" name="invoice_status" value={params.invoice_status} /> : null}
            {params.period ? <input type="hidden" name="period" value={params.period} /> : null}
            <label className={styles.box}>
              <span>Search</span>
              <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Affiliate or INV- reference" />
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
            {periods.length ? (
              <span className={styles.periods} aria-label="Period">
                <Link href={buildTableHref('/invoices', withoutPeriod, {})} aria-current={!params.period ? 'true' : undefined}>
                  All periods
                </Link>
                {periods.map((p) => (
                  <Link key={p} href={buildTableHref('/invoices', withoutPeriod, { period: p })} aria-current={params.period === p ? 'true' : undefined}>
                    {periodLabel(`${p}-01`)}
                  </Link>
                ))}
              </span>
            ) : null}
          </form>

          {!result.ok ? (
            <div className={ui.errorBox} role="alert">
              <b>Couldn&apos;t load invoices</b>
              <p>{result.error}</p>
            </div>
          ) : !page || page.items.length === 0 ? (
            hasFilters ? (
              <div className={ui.empty}>
                <b>No invoices match these filters</b>
                <Link href="/invoices" className={ui.btn}>
                  Clear filters
                </Link>
              </div>
            ) : (
              <div className={ui.empty}>
                <b>No invoices</b>
                <p>Generate a settlement period to create invoice records from the payout ledger.</p>
              </div>
            )
          ) : (
            <>
              <div className={ui.tableWrap}>
                <table className={ui.table}>
                  <caption className="afx-visually-hidden">Settlement invoices</caption>
                  <colgroup>
                    <col style={{ width: '16%' }} />
                    <col style={{ width: '18%' }} />
                    <col className={ui.colCreated} style={{ width: '11%' }} />
                    <col style={{ width: '14%' }} />
                    <col style={{ width: '128px' }} />
                    <col className={ui.colContact} style={{ width: '9%' }} />
                    <col style={{ width: '104px' }} />
                    <col className={ui.colCreated} style={{ width: '11%' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col">Reference</th>
                      <th scope="col">Affiliate</th>
                      <th scope="col" className={ui.colCreated}>
                        Period
                      </th>
                      <th scope="col">Amount</th>
                      <th scope="col">Status</th>
                      <th scope="col" className={ui.colContact}>
                        Document
                      </th>
                      <th scope="col">Payment</th>
                      <th scope="col" className={ui.colCreated}>
                        Updated
                      </th>
                      <th scope="col">
                        <span className="afx-visually-hidden">Delete</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.items.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <Link href={`/invoices/${row.id}`} className={styles.refLink}>
                            {row.invoice_reference ?? row.id.slice(0, 8)}
                          </Link>
                        </td>
                        <td>
                          <span className={styles.cellStack}>
                            <b className={ui.ellipsis}>{nameOf(row.affiliate_id)}</b>
                            <span className={ui.sub}>{row.ledger_event_count ?? 0} ledger events</span>
                          </span>
                        </td>
                        <td className={ui.colCreated}>
                          <span className={styles.cellStack}>
                            <span>{periodLabel(row.period_start)}</span>
                            <span className={ui.sub}>
                              {row.period_start} → {row.period_end}
                            </span>
                          </span>
                        </td>
                        <td>
                          <span className={styles.cellStack}>
                            <b>{formatMoney(row.amount, row.currency)}</b>
                            {row.approved_amount != null && Math.abs(row.approved_amount - row.amount) >= 0.005 ? (
                              <span className={ui.sub}>approved {formatMoney(row.approved_amount, row.currency)}</span>
                            ) : null}
                          </span>
                        </td>
                        <td>
                          <span className={`${ui.pill} ${ui[INVOICE_STATUS_TONE[row.invoice_status] ?? 'tone-archived']}`}>{statusLabel(row.invoice_status)}</span>
                        </td>
                        <td className={`${ui.colContact} ${ui.sub}`}>{row.has_document ? 'Uploaded' : '—'}</td>
                        <td>
                          {row.payment_status ? (
                            <span className={`${ui.pill} ${ui[PAYMENT_STATUS_TONE[row.payment_status] ?? 'tone-archived']}`}>{statusLabel(row.payment_status)}</span>
                          ) : (
                            <span className={ui.muted}>—</span>
                          )}
                        </td>
                        <td className={`${ui.colCreated} ${ui.sub}`}>{formatAffiliateDate(row.updated_at, timezone)}</td>
                        <td>
                          <DeleteRecordButton resource="invoices" id={row.id} name={row.invoice_reference ?? row.id.slice(0, 8)} kind="invoice" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className={ui.cards} aria-label="Settlement invoices">
                {page.items.map((row) => (
                  <li key={row.id}>
                    <Link className={ui.mCard} href={`/invoices/${row.id}`}>
                      <span className={ui.mCardTop}>
                        <b>{nameOf(row.affiliate_id)}</b>
                        <span className={`${ui.pill} ${ui[INVOICE_STATUS_TONE[row.invoice_status] ?? 'tone-archived']}`}>{statusLabel(row.invoice_status)}</span>
                      </span>
                      <span className={`${ui.sub} ${ui.mono}`}>{row.invoice_reference ?? row.id.slice(0, 8)}</span>
                      <span className={ui.sub}>
                        {periodLabel(row.period_start)} · <b>{formatMoney(row.amount, row.currency)}</b>
                        {row.payment_status ? ` · payment ${statusLabel(row.payment_status).toLowerCase()}` : ''}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className={ui.pagination}>
                <PaginationBar
                  page={page.page}
                  totalPages={page.totalPages}
                  total={page.total}
                  pageSize={page.pageSize}
                  hrefForPage={tableHrefFactory('/invoices', query)}
                />
              </div>
            </>
          )}
        </section>
      </div>
    </ClearAdminShell>
  );
}
