import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import { PAYMENT_STATUSES } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listPayments } from '@/lib/finance/finance-service';
import { loadAssignmentRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';
import { formatMoney } from '@/lib/format';
import { canUpdatePayment, periodLabel, statusLabel, sumByCurrency } from '@/lib/finance/finance-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { PaymentsTable, type PaymentRow } from '@/components/payments-table';
import { batchUpdatePaymentsAction, loadPaymentHistoryAction, updatePaymentAction } from '../invoices/actions';
import ui from '../clear-ui.module.css';
import styles from '../invoices/finance.module.css';

type Params = {
  q?: string;
  affiliate_id?: string;
  /** Optional payment status filter (additive). */
  payment_status?: string;
  page?: string;
  pageSize?: string;
  error?: string;
  updated?: string;
  skipped?: string;
  skip_reason?: string;
};

type SearchParams = Promise<Params>;
type ListResult = Awaited<ReturnType<typeof listPayments>>;
type Ref = { id: string; name: string };
type Action = (formData: FormData) => Promise<void>;

const PAGE_SIZES = [10, 25, 50, 100];
const SEARCH_KEYS = ['invoice_reference', 'affiliate_id', 'invoice_status', 'payment_status', 'payment_date', 'latest_payment_note', 'currency'];

export default async function PaymentsPage({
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
  const [result, refs, locale] = await Promise.all([
    listPayments({ affiliate_id: params.affiliate_id }),
    loadAssignmentRefs().catch(() => null),
    loadAdminLocale(),
  ]);

  return (
    <PaymentsScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      params={params}
      result={result}
      affiliates={refs ? refs.affiliates.map(({ id, name }) => ({ id, name })) : []}
      actions={{ update: updatePaymentAction, batch: batchUpdatePaymentsAction, history: loadPaymentHistoryAction }}
    />
  );
}

export function PaymentsScreen({
  user,
  brand,
  timezone,
  params,
  result,
  affiliates,
  actions,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  params: Params;
  result: ListResult;
  affiliates: Ref[];
  actions: { update: Action; batch: Action; history: Parameters<typeof PaymentsTable>[0]['loadHistory'] };
}) {
  const affiliateName = new Map(affiliates.map((a) => [a.id, a.name]));
  const nameOf = (id: string) => affiliateName.get(id) ?? `${id.slice(0, 8)}…`;
  const all = result.ok ? result.value : [];
  const searched = all.filter((row) =>
    matchesQuery({ ...row, affiliate_name: affiliateName.get(row.affiliate_id) } as unknown as Record<string, unknown>, params.q, [...SEARCH_KEYS, 'affiliate_name']),
  );
  const filtered = params.payment_status ? searched.filter((row) => row.payment_status === params.payment_status) : searched;
  const page = result.ok ? paginateRows(filtered, { page: params.page, pageSize: params.pageSize }) : null;
  const query = { q: params.q, affiliate_id: params.affiliate_id, payment_status: params.payment_status, pageSize: params.pageSize };
  const { payment_status: _omit, ...withoutStatus } = query;
  void _omit;

  const count = (status: string) => (status ? searched.filter((r) => r.payment_status === status).length : searched.length);
  const money = (rows: typeof all) => sumByCurrency(rows.map((r) => ({ amount: r.approved_amount ?? r.amount, currency: r.currency })), formatMoney);
  const failed = searched.filter((r) => r.payment_status === 'failed');
  const hasFilters = Boolean(params.q?.trim() || params.affiliate_id || params.payment_status);
  const affiliateOptions =
    params.affiliate_id && !affiliateName.has(params.affiliate_id) ? [{ id: params.affiliate_id, name: `${params.affiliate_id.slice(0, 8)}…` }, ...affiliates] : affiliates;
  const pageSize = page?.pageSize ?? 25;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);
  const statusHref = (status: string) => buildTableHref('/payments', withoutStatus, { payment_status: status || undefined });

  const rows: PaymentRow[] = (page?.items ?? []).map((row) => ({
    id: row.id,
    reference: row.invoice_reference ?? row.id.slice(0, 8),
    affiliateName: nameOf(row.affiliate_id),
    period: periodLabel(row.period_start),
    amount: formatMoney(row.approved_amount ?? row.amount, row.currency),
    invoiceStatus: row.invoice_status,
    paymentStatus: row.payment_status,
    date: row.payment_date,
    paymentReference: row.payment_reference ?? null,
    note: row.latest_payment_note,
    editable: canUpdatePayment(row.invoice_status, row.payment_status),
  }));

  return (
    <ClearAdminShell brand={brand} activeHref="/payments" user={user} crumbs={[{ label: 'Finance' }, { label: 'Payments' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Payments</h1>
            <p className={ui.lede}>Track payment status, dates, references and history for approved settlements.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/invoices" className={ui.btn}>
              Review invoices
            </Link>
          </div>
        </header>

        {params.error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Couldn&apos;t update payment</b>
            <span>{params.error}</span>
          </div>
        ) : null}
        {params.updated ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            {params.updated === '1' && !params.skipped ? 'Payment updated.' : `Payment updated for ${params.updated} invoice(s).`}
            {params.skipped ? ` Skipped ${params.skipped}${params.skip_reason ? ` (${params.skip_reason})` : ''}.` : ''}
          </p>
        ) : null}

        {result.ok ? (
          <div className={ui.kpis}>
            <Link href={statusHref('pending')} className={`${ui.kpi} ${styles.kpiLink}`}>
              <span>To pay</span>
              <b>{count('pending')}</b>
              <small>{money(searched.filter((r) => r.payment_status === 'pending'))}</small>
            </Link>
            <Link href={statusHref('processing')} className={`${ui.kpi} ${styles.kpiLink}`}>
              <span>Processing</span>
              <b>{count('processing')}</b>
              <small>{money(searched.filter((r) => r.payment_status === 'processing'))}</small>
            </Link>
            <Link href={statusHref('paid')} className={`${ui.kpi} ${styles.kpiLink}`}>
              <span>Paid</span>
              <b>{count('paid')}</b>
              <small>{money(searched.filter((r) => r.payment_status === 'paid'))}</small>
            </Link>
            <Link href={statusHref('failed')} className={`${ui.kpi} ${styles.kpiLink}`}>
              <span>Failed</span>
              <b>{failed.length}</b>
              <small>{failed.length ? money(failed) : 'None'}</small>
            </Link>
          </div>
        ) : null}

        {failed.length && params.payment_status !== 'failed' ? (
          <p className={styles.failNote}>
            <b>
              {failed.length} failed {failed.length === 1 ? 'payment' : 'payments'}
            </b>
            <span>Move them back to pending or processing once the bank details are fixed.</span>
            <Link href={statusHref('failed')} className={`${ui.cardLink} ${ui.pushRight}`}>
              Open →
            </Link>
          </p>
        ) : null}

        <section className={ui.card} aria-label="Payment records">
          <div className={ui.toolbar}>
            <nav className={ui.tabs} aria-label="Filter by payment status">
              {[{ value: '', label: 'All' }, ...PAYMENT_STATUSES.map((s) => ({ value: s, label: statusLabel(s) }))].map((tab) => (
                <Link key={tab.value || 'all'} className={ui.tab} href={statusHref(tab.value)} aria-current={(params.payment_status ?? '') === tab.value ? 'page' : undefined}>
                  {tab.label}
                  {result.ok ? <span className={ui.tabCount}>{count(tab.value)}</span> : null}
                </Link>
              ))}
            </nav>
            {hasFilters ? (
              <Link href="/payments" className={`${ui.cardLink} ${ui.pushRight}`}>
                Clear filters
              </Link>
            ) : null}
          </div>
          <form method="get" role="search" className={styles.filters}>
            {params.payment_status ? <input type="hidden" name="payment_status" value={params.payment_status} /> : null}
            <label className={styles.box}>
              <span>Search</span>
              <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Reference, affiliate, status" />
            </label>
            {affiliateOptions.length ? (
              <label className={styles.box}>
                <span>Affiliate</span>
                <SearchSelect name="affiliate_id" defaultValue={params.affiliate_id ?? ''}>
                  <option value="">All affiliates</option>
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
          </form>

          {!result.ok ? (
            <div className={ui.errorBox} role="alert">
              <b>Couldn&apos;t load payments</b>
              <p>{result.error}</p>
            </div>
          ) : !page || page.items.length === 0 ? (
            hasFilters ? (
              <div className={ui.empty}>
                <b>No payments match these filters</b>
                <Link href="/payments" className={ui.btn}>
                  Clear filters
                </Link>
              </div>
            ) : (
              <div className={ui.empty}>
                <b>No payments yet</b>
                <p>Approve an invoice to begin payment tracking.</p>
                <Link href="/invoices" className={ui.btn}>
                  Go to invoices
                </Link>
              </div>
            )
          ) : (
            <>
              <PaymentsTable rows={rows} timezone={timezone} updateAction={actions.update} batchAction={actions.batch} loadHistory={actions.history} />
              <div className={ui.pagination}>
                <PaginationBar
                  page={page.page}
                  totalPages={page.totalPages}
                  total={page.total}
                  pageSize={page.pageSize}
                  hrefForPage={tableHrefFactory('/payments', query)}
                />
              </div>
            </>
          )}
        </section>
        <p className={ui.note}>Only approved invoices can change payment status. Paid is final; corrections go into next month&apos;s settlement.</p>
      </div>
    </ClearAdminShell>
  );
}
