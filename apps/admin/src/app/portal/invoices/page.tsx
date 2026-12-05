import { Fragment } from 'react';
import { DeleteRecordButton } from '@/components/delete-record-button';
import Link from 'next/link';
import type { AffiliateInvoiceSummary } from '@affluxa/shared';
import { requirePortalPage } from '@/lib/affiliate-portal/portal-page';
import { listAffiliateInvoices } from '@/lib/affiliate-portal/portal-service';
import {
  canUploadInvoice,
  effectiveAmount,
  fileKind,
  fileSize,
  invoiceNeedingUpload,
  invoiceTotals,
  portalInvoiceExplain,
  portalInvoiceStatusLabel,
  portalInvoiceSteps,
  sortInvoices,
} from '@/lib/affiliate-portal/invoices-view';
import { periodRange } from '@/lib/affiliate-portal/invoices-view';
import { INVOICE_STATUS_TONE, PAYMENT_STATUS_TONE, periodLabel, statusLabel, sumByCurrency } from '@/lib/finance/finance-view';
import { formatAffiliateDate, formatAffiliateDateTime } from '@/lib/affiliates/affiliate-view';
import { formatMoney } from '@/lib/format';
import { PortalShell } from '@/components/portal-shell';
import { PortalInvoiceUpload } from '@/components/portal-invoice-upload';
import { CopyButton } from '@/components/copy-button';
import { uploadInvoiceDocumentAction } from './actions';
import { loadPortalInvoiceDetail, type PortalInvoiceDetailResult } from './invoice-detail';
import { loadPortalShellProps, type PortalShellProps } from '../profile/shell-props';
import ui from '../../clear-ui.module.css';
import styles from './page.module.css';

/** Canonical copy: apps/affiliate/src/screens/InvoicesScreen.ts (invoicesCopy). */
const DESCRIPTION =
  'Your settlement periods, approved amounts, upload status, payment status/date/notes. Documents are private to you and admins.';

type Query = { invoice?: string; uploaded?: string; error?: string };
type Action = (formData: FormData) => Promise<void>;
type ListResult = { ok: true; value: AffiliateInvoiceSummary[] } | { ok: false; error: string; status?: number };

const STEP_CLASS: Record<string, string | undefined> = { done: styles.stepDone, current: styles.stepCurrent, bad: styles.stepBad };

export default async function PortalInvoicesPage({ searchParams }: { searchParams: Promise<Query> }) {
  const ctx = await requirePortalPage('affiliate.invoices.read', '/portal/invoices');
  const query = await searchParams;
  const result = await listAffiliateInvoices(ctx.profile.affiliate_id);
  const rows = result.ok ? sortInvoices(result.value) : [];
  const selectedId = query.invoice || invoiceNeedingUpload(rows)?.id || rows[0]?.id || null;
  const detail = result.ok && selectedId ? loadPortalInvoiceDetail(ctx.profile.affiliate_id, selectedId) : null;

  return (
    <PortalInvoicesScreen
      shell={await loadPortalShellProps(ctx)}
      timezone={ctx.timezone}
      now={new Date().toISOString()}
      result={result}
      detail={detail}
      query={query}
      actions={{ upload: uploadInvoiceDocumentAction }}
    />
  );
}

function money(value: number, currency: string): string {
  return formatMoney(value, currency);
}

/** Date-only (YYYY-MM-DD) values are calendar dates: format them in UTC so they never shift a day. */
function day(value: string | null | undefined): string | null {
  if (!value) return null;
  return formatAffiliateDate(value.length === 10 ? `${value}T12:00:00Z` : value, 'UTC');
}

function rowSub(row: AffiliateInvoiceSummary): string {
  if (row.invoice_status === 'paid' || row.payment_status === 'paid') return row.payment_date ? `Paid on ${day(row.payment_date)}` : 'Paid';
  if (row.invoice_status === 'approved' && row.payment_status === 'processing') return 'Payment on its way';
  if (row.invoice_status === 'approved' && row.payment_status === 'failed') return 'Payment failed';
  if (row.invoice_status === 'rejected') return 'Upload a corrected invoice';
  if (row.invoice_status === 'awaiting_upload') return 'Upload your invoice';
  return '';
}

function reference(row: AffiliateInvoiceSummary): string {
  return row.invoice_reference ?? row.id;
}

export function PortalInvoicesScreen({
  shell,
  timezone,
  now,
  result,
  detail,
  query,
  actions,
}: {
  shell: PortalShellProps;
  timezone: string;
  now: string;
  result: ListResult;
  detail: PortalInvoiceDetailResult | null;
  query: Query;
  actions: { upload: Action };
}) {
  const product = shell.brand || 'Affluxa';
  const rows = result.ok ? sortInvoices(result.value) : [];
  const action = invoiceNeedingUpload(rows);
  const selected = detail?.ok ? detail.value : null;
  const year = new Date(now).getUTCFullYear();
  const totals = invoiceTotals(rows, year);

  let body;
  if (!result.ok) {
    body = (
      <div className={ui.errorBox} role="alert">
        <b>We couldn&apos;t load your invoices</b>
        <p>Your invoices and payments are safe — this is a display problem. Try again in a moment.</p>
        <p className={ui.sub}>{result.error}</p>
        <div>
          <Link href="/portal/invoices" className={ui.btn}>
            Try again
          </Link>
        </div>
      </div>
    );
  } else if (rows.length === 0) {
    body = (
      <div className={ui.empty}>
        <b>No invoices yet</b>
        <p>{product} creates a settlement statement at the start of each month for the leads sold in the month before. It will show up here with the amount to invoice.</p>
      </div>
    );
  } else {
    body = (
      <>
        {action && canUploadInvoice(action.invoice_status) ? (
          <ActionCard invoice={action} upload={actions.upload} />
        ) : null}

        <div className={`${ui.kpis} ${styles.kpis3}`}>
          <div className={ui.kpi}>
            <span>Paid in {year}</span>
            <b>{totals.paid.length ? sumByCurrency(totals.paid, money) : '—'}</b>
            <small>{totals.paidCount === 1 ? '1 settlement' : `${totals.paidCount} settlements`}</small>
          </div>
          <div className={ui.kpi}>
            <span>On its way</span>
            <b>{totals.onItsWay.length ? sumByCurrency(totals.onItsWay, money) : '—'}</b>
            <small>{totals.onItsWay.length ? 'Uploaded or approved, not paid yet' : 'Nothing waiting'}</small>
          </div>
          <div className={ui.kpi}>
            <span>Last payment</span>
            <b>{totals.lastPaid ? (day(totals.lastPaid.payment_date) ?? periodLabel(totals.lastPaid.period_start)) : '—'}</b>
            <small>
              {totals.lastPaid
                ? `${money(effectiveAmount(totals.lastPaid), totals.lastPaid.currency)}${totals.lastPaid.payment_reference ? ` · ${totals.lastPaid.payment_reference}` : ''}`
                : 'No payments yet'}
            </small>
          </div>
        </div>

        <div className={ui.split}>
          <section className={ui.card} aria-labelledby="inv-list">
            <div className={ui.cardHead}>
              <h2 className={ui.cardTitle} id="inv-list">
                Settlement periods
              </h2>
              <span className={ui.cardNote}>{rows.length === 1 ? '1 invoice' : `${rows.length} invoices`}</span>
            </div>
            <div className={ui.tableWrap}>
              <table className={ui.table}>
                <thead>
                  <tr>
                    <th className={styles.colPeriod}>Period</th>
                    <th className={styles.colRef}>Reference</th>
                    <th className={`${styles.colAmount} ${ui.num}`}>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const on = row.id === selected?.invoice.id;
                    return (
                      <tr key={row.id} className={on ? ui.rowActive : undefined} aria-current={on ? 'true' : undefined}>
                        <td>
                          <Link href={`/portal/invoices?invoice=${encodeURIComponent(row.id)}#invoice-detail`} className={styles.periodLink}>
                            {periodLabel(row.period_start)}
                          </Link>
                        </td>
                        <td>
                          <span className={`${ui.mono} ${ui.ellipsis}`}>{reference(row)}</span>
                        </td>
                        <td className={ui.num}>{money(effectiveAmount(row), row.currency)}</td>
                        <td>
                          <span className={styles.cellStack}>
                            <span className={`${ui.pill} ${ui[INVOICE_STATUS_TONE[row.invoice_status] ?? 'tone-archived']}`}>{portalInvoiceStatusLabel(row.invoice_status)}</span>
                            {rowSub(row) ? <span className={ui.sub}>{rowSub(row)}</span> : null}
                          </span>
                        </td>
                        <td>
                          <DeleteRecordButton resource="invoices" id={row.id} name={reference(row)} kind="invoice" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <ul className={ui.cards} aria-label="Invoices">
              {rows.map((row) => (
                <li key={row.id}>
                  <Link
                    href={`/portal/invoices?invoice=${encodeURIComponent(row.id)}#invoice-detail`}
                    className={`${ui.mCard} ${row.id === selected?.invoice.id ? styles.cardActive : ''}`}
                    aria-current={row.id === selected?.invoice.id ? 'true' : undefined}
                  >
                    <span className={ui.mCardTop}>
                      <b>{periodLabel(row.period_start)}</b>
                      <span className={`${ui.pill} ${ui[INVOICE_STATUS_TONE[row.invoice_status] ?? 'tone-archived']}`}>{portalInvoiceStatusLabel(row.invoice_status)}</span>
                    </span>
                    <span className={ui.sub}>
                      <span className={ui.mono}>{reference(row)}</span> · <b>{money(effectiveAmount(row), row.currency)}</b>
                    </span>
                    {rowSub(row) ? <span className={ui.sub}>{rowSub(row)}</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <div className={ui.col} id="invoice-detail">
            {detail && !detail.ok ? (
              <section className={ui.card}>
                <div className={ui.emptySm} role="alert">
                  <b>{detail.status === 404 ? 'Invoice not found' : 'This invoice isn’t available'}</b>
                  <p>{detail.status === 404 ? 'It may have been regenerated under a new reference.' : 'You can only open your own invoices.'}</p>
                </div>
              </section>
            ) : selected ? (
              <InvoiceDetail detail={selected} timezone={timezone} upload={actions.upload} showUpload={selected.invoice.id !== action?.id} />
            ) : null}
          </div>
        </div>
      </>
    );
  }

  return (
    <PortalShell activeHref="/portal/invoices" user={shell.user} company={shell.company} brand={shell.brand} greeting={shell.greeting}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Invoices</h1>
            <p className={ui.lede}>{DESCRIPTION}</p>
          </div>
        </header>

        {query.uploaded ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            <b>Invoice uploaded.</b>
            <span>{product} will review it — you&apos;ll see the status change here.</span>
          </p>
        ) : null}
        {query.error ? (
          <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Couldn&apos;t upload.</b>
            <span>{query.error}</span>
          </p>
        ) : null}

        {body}
      </div>
    </PortalShell>
  );
}

function ActionCard({ invoice, upload }: { invoice: AffiliateInvoiceSummary; upload: Action }) {
  const rejected = invoice.invoice_status === 'rejected';
  const period = periodLabel(invoice.period_start);
  const amount = money(invoice.amount, invoice.currency);
  return (
    <section className={`${ui.card} ${styles.action} ${rejected ? styles.actionBad : ''}`} aria-labelledby="inv-action">
      <div className={ui.cardHead}>
        <span className={`${ui.pill} ${ui[rejected ? 'tone-bad' : 'tone-paused']}`}>{rejected ? 'Needs changes' : 'Upload needed'}</span>
      </div>
      <h2 className={ui.cardTitle} id="inv-action">
        {rejected ? `Please upload a corrected invoice for ${period}` : `Upload your tax invoice for ${period}`}
      </h2>
      {rejected && invoice.rejection_reason ? (
        <p className={styles.reason}>
          <b>What to fix:</b> {invoice.rejection_reason}
        </p>
      ) : null}
      <div className={styles.actionGrid}>
        <div className={ui.col}>
          <div className={styles.amount}>
            <span className={ui.eyebrow}>Amount to invoice</span>
            <b>{amount}</b>
            <span className={ui.sub}>
              {invoice.ledger_event_count != null ? `${invoice.ledger_event_count} settlement event(s) · ` : ''}
              {periodRange(invoice.period_start, invoice.period_end)}
            </span>
          </div>
          <div className={styles.billTo}>
            <div className={styles.billHead}>
              <b>Put this on your invoice</b>
              <CopyButton value={reference(invoice)} label="Copy reference" className={`${ui.btn} ${ui.btnSm}`} />
            </div>
            <dl className={ui.kv}>
              <dt>Reference</dt>
              <dd className={ui.mono}>{reference(invoice)}</dd>
              <dt>Amount</dt>
              <dd>
                <b>{amount}</b>
              </dd>
              <dt>Period</dt>
              <dd>
                {periodRange(invoice.period_start, invoice.period_end)}
              </dd>
            </dl>
          </div>
        </div>
        <PortalInvoiceUpload key={`${invoice.id}-${invoice.updated_at}`} action={upload} invoiceId={invoice.id} replacing={rejected} />
      </div>
    </section>
  );
}

function InvoiceDetail({
  detail,
  timezone,
  upload,
  showUpload,
}: {
  detail: { invoice: AffiliateInvoiceSummary; documents: Array<{ id: string; filename: string; content_type: string; byte_size: number; created_at: string }>; payment_history: Array<{ id: string; from_status: string | null; to_status: string; payment_date: string | null; payment_reference: string | null; note: string | null; created_at: string }> };
  timezone: string;
  upload: Action;
  showUpload: boolean;
}) {
  const { invoice, documents, payment_history } = detail;
  const amount = money(invoice.amount, invoice.currency);
  const paidOn = day(invoice.payment_date);
  const adjusted = invoice.approved_amount != null && Math.abs(invoice.approved_amount - invoice.amount) >= 0.005;
  const status = invoice.invoice_status;
  const boxTone =
    status === 'paid' || (status === 'approved' && invoice.payment_status !== 'failed')
      ? styles.statusOk
      : status === 'rejected' || invoice.payment_status === 'failed'
        ? styles.statusBad
        : status === 'awaiting_upload'
          ? styles.statusWarn
          : '';
  const fields: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: 'Reference', value: reference(invoice), mono: true },
    { label: 'Period', value: periodRange(invoice.period_start, invoice.period_end) },
    { label: 'Amount', value: amount },
    {
      label: 'Approved amount',
      value:
        invoice.approved_amount == null
          ? '—'
          : `${money(invoice.approved_amount, invoice.currency)}${adjusted ? ` (adjusted ${money(invoice.approved_amount - invoice.amount, invoice.currency)})` : ''}`,
    },
    { label: 'Upload status', value: documents.length || invoice.has_document ? (status === 'rejected' ? 'Rejected' : 'Uploaded') : 'Not uploaded' },
    { label: 'Payment status', value: invoice.payment_status ? statusLabel(invoice.payment_status) : '—' },
    { label: 'Payment date', value: paidOn ?? '—' },
    { label: 'Payment reference', value: invoice.payment_reference ?? '—', mono: Boolean(invoice.payment_reference) },
    { label: 'Payment note', value: invoice.notes ?? '—' },
  ];

  return (
    <section className={ui.card} aria-labelledby="inv-detail">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="inv-detail">
          {periodLabel(invoice.period_start)}
        </h2>
        <span className={`${ui.cardNote} ${ui.mono}`}>{reference(invoice)}</span>
      </div>

      <ol className={styles.stepper} aria-label="Invoice progress">
        {portalInvoiceSteps(status).map((step) => (
          <li key={step.key} className={`${styles.step} ${STEP_CLASS[step.state] ?? ''}`} aria-current={step.state === 'current' ? 'step' : undefined}>
            {step.label}
          </li>
        ))}
      </ol>

      <div className={`${styles.statusBox} ${boxTone}`}>
        <b>{portalInvoiceStatusLabel(status)}</b>
        <span>{portalInvoiceExplain(invoice, amount, paidOn)}</span>
      </div>

      <dl className={ui.kv}>
        {fields.map((field) => (
          <Fragment key={field.label}>
            <dt>{field.label}</dt>
            <dd className={field.mono ? ui.mono : undefined}>{field.value}</dd>
          </Fragment>
        ))}
      </dl>

      {invoice.rejection_reason ? (
        <p className={styles.reason}>
          <b>Rejection reason:</b> {invoice.rejection_reason}
        </p>
      ) : null}

      <h3 className={styles.subTitle}>Your document</h3>
      {documents.length === 0 ? (
        <p className={ui.note}>{invoice.has_document ? 'A document is on file for this invoice.' : 'Not uploaded yet.'}</p>
      ) : (
        <ul className={styles.docs} aria-label="Your invoice documents">
          {documents.map((doc) => (
            <li key={doc.id} className={styles.doc}>
              <span className={styles.fileBadge} aria-hidden="true">
                {fileKind(doc.content_type, doc.filename)}
              </span>
              <span className={styles.docText}>
                <b className={ui.ellipsis}>{doc.filename}</b>
                <span className={ui.sub}>
                  {fileSize(doc.byte_size)} · uploaded {formatAffiliateDateTime(doc.created_at, timezone)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {showUpload && canUploadInvoice(status) ? (
        <PortalInvoiceUpload key={`${invoice.id}-${invoice.updated_at}`} action={upload} invoiceId={invoice.id} replacing={documents.length > 0 || invoice.has_document} />
      ) : null}

      <h3 className={styles.subTitle}>Payment history</h3>
      {payment_history.length === 0 ? (
        <p className={ui.note}>No payment activity yet — it starts once your invoice is approved.</p>
      ) : (
        <ul className={styles.hist} aria-label="Payment history">
          {payment_history.map((row) => (
            <li key={row.id} className={styles.histRow}>
              <span className={ui.sub}>{formatAffiliateDateTime(row.created_at, timezone)}</span>
              <span>
                <span className={`${ui.pill} ${ui[PAYMENT_STATUS_TONE[row.to_status] ?? 'tone-archived']}`}>{statusLabel(row.to_status)}</span>
              </span>
              {row.payment_date || row.payment_reference ? (
                <span className={ui.sub}>
                  {row.payment_date ? `Date ${day(row.payment_date)}` : ''}
                  {row.payment_date && row.payment_reference ? ' · ' : ''}
                  {row.payment_reference ? `Ref ${row.payment_reference}` : ''}
                </span>
              ) : null}
              {row.note ? <span className={ui.sub}>{row.note}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
