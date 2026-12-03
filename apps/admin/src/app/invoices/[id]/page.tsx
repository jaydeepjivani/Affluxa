import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { getAdminInvoice } from '@/lib/finance/finance-service';
import { loadAssignmentRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { formatAffiliateDate, formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { formatMoney } from '@/lib/format';
import { INVOICE_STATUS_TONE, PAYMENT_STATUS_TONE, canReview, canUpdatePayment, invoiceSteps, periodLabel, statusLabel } from '@/lib/finance/finance-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { CopyButton } from '@/components/copy-button';
import { InvoiceReviewForm, PaymentUpdateForm } from '@/components/finance-forms';
import { reviewInvoiceAction, updatePaymentAction } from '../actions';
import ui from '../../clear-ui.module.css';
import styles from '../finance.module.css';

type Params = Promise<{ id: string }>;
type Query = { error?: string; reviewed?: string };
type SearchParams = Promise<Query>;
type Result = Awaited<ReturnType<typeof getAdminInvoice>>;
type Action = (formData: FormData) => Promise<void>;

const STEP_CLASS: Record<string, string> = { done: 'stepDone', current: 'stepCurrent', bad: 'stepBad', todo: '' };

function fileExt(name: string): string {
  const ext = name.split('.').pop();
  return ext && ext !== name ? ext.slice(0, 4).toUpperCase() : 'FILE';
}

function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default async function InvoiceDetailPage({
  params,
  searchParams,
}: {
  params: Params;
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

  const { id } = await params;
  const query = await searchParams;
  const [result, refs, locale] = await Promise.all([getAdminInvoice(id), loadAssignmentRefs().catch(() => null), loadAdminLocale()]);
  const affiliateName = result.ok ? refs?.affiliates.find((a) => a.id === result.value.invoice.affiliate_id)?.name ?? null : null;

  return (
    <InvoiceDetailScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      result={result}
      affiliateName={affiliateName}
      query={query}
      actions={{ review: reviewInvoiceAction, payment: updatePaymentAction }}
    />
  );
}

export function InvoiceDetailScreen({
  user,
  brand,
  timezone,
  result,
  affiliateName,
  query,
  actions,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  result: Result;
  affiliateName: string | null;
  query: Query;
  actions: { review: Action; payment: Action };
}) {
  if (!result.ok) {
    return (
      <ClearAdminShell brand={brand} activeHref="/invoices" user={user} crumbs={[{ label: 'Finance' }, { label: 'Invoices', href: '/invoices' }]}>
        <div className={ui.page}>
          <header className={ui.header}>
            <div className={ui.headerText}>
              <h1 className={ui.title}>Invoice</h1>
              <p className={ui.lede}>Not found</p>
            </div>
          </header>
          <div className={ui.errorBox} role="alert">
            <b>{result.error}</b>
            <p>It may have been regenerated under a new reference.</p>
          </div>
          <div>
            <Link href="/invoices" className={ui.btn}>
              Back to invoices
            </Link>
          </div>
        </div>
      </ClearAdminShell>
    );
  }

  const { invoice, documents, payment_history, reconciliation } = result.value;
  const reference = invoice.invoice_reference ?? 'Invoice';
  const tz = invoice.timezone ?? 'UTC';
  const name = affiliateName ?? `${invoice.affiliate_id.slice(0, 8)}…`;
  const steps = invoiceSteps(invoice.invoice_status);

  let actionCard;
  if (canReview(invoice.invoice_status)) {
    actionCard = (
      <section className={ui.card} aria-labelledby="inv-review">
        <h2 className={ui.cardTitle} id="inv-review">
          Review
        </h2>
        <p className={ui.note}>{documents.length ? 'Check the uploaded document against the settlement amount.' : 'No document is attached yet.'}</p>
        <InvoiceReviewForm
          action={actions.review}
          invoiceId={invoice.id}
          amount={invoice.amount}
          currency={invoice.currency}
          notes={invoice.notes}
          ledgerExpected={reconciliation.ok ? reconciliation.expected : reconciliation.expected ?? null}
        />
      </section>
    );
  } else if (canUpdatePayment(invoice.invoice_status, invoice.payment_status)) {
    actionCard = (
      <section className={ui.card} aria-labelledby="inv-pay">
        <h2 className={ui.cardTitle} id="inv-pay">
          Payment update
        </h2>
        <PaymentUpdateForm
          action={actions.payment}
          invoiceId={invoice.id}
          current={invoice.payment_status}
          defaults={{ date: invoice.payment_date, reference: invoice.payment_reference }}
          idPrefix="inv-pay"
        />
      </section>
    );
  } else if (invoice.invoice_status === 'paid' || invoice.payment_status === 'paid') {
    actionCard = (
      <div className={styles.paidBox}>
        <span>
          ✓ <b>Paid {formatMoney(invoice.approved_amount ?? invoice.amount, invoice.currency)}</b>
          {invoice.payment_date ? ` on ${invoice.payment_date}` : ''}
          {invoice.payment_reference ? ` · ${invoice.payment_reference}` : ''}
        </span>
        <span className={ui.sub}>Paid is final. Corrections go into next month&apos;s settlement.</span>
      </div>
    );
  } else if (invoice.invoice_status === 'rejected') {
    actionCard = (
      <section className={ui.card} aria-labelledby="inv-rej">
        <h2 className={ui.cardTitle} id="inv-rej">
          Rejected — waiting for a new upload
        </h2>
        <p className={ui.note}>The affiliate sees your reason and can upload a corrected document. It comes back here as Uploaded.</p>
      </section>
    );
  } else {
    actionCard = (
      <section className={ui.card} aria-labelledby="inv-wait">
        <h2 className={ui.cardTitle} id="inv-wait">
          Waiting for the affiliate
        </h2>
        <p className={ui.note}>
          {name} hasn&apos;t uploaded their tax invoice for this period yet. Review opens once a document is uploaded.
        </p>
      </section>
    );
  }

  return (
    <ClearAdminShell brand={brand} activeHref="/invoices" user={user} crumbs={[{ label: 'Finance' }, { label: 'Invoices', href: '/invoices' }, { label: reference }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <div className={ui.titleRow}>
              <h1 className={ui.title}>{reference}</h1>
              <span className={`${ui.pill} ${ui.pillLg} ${ui[INVOICE_STATUS_TONE[invoice.invoice_status] ?? 'tone-archived']}`}>{statusLabel(invoice.invoice_status)}</span>
              {invoice.payment_status ? (
                <span className={`${ui.pill} ${ui[PAYMENT_STATUS_TONE[invoice.payment_status] ?? 'tone-archived']}`}>Payment: {statusLabel(invoice.payment_status)}</span>
              ) : null}
            </div>
            <p className={ui.lede}>
              {name} · Period {invoice.period_start} → {invoice.period_end} ({tz})
            </p>
          </div>
          <div className={ui.headerActions}>
            {invoice.invoice_reference ? <CopyButton value={invoice.invoice_reference} label="Copy reference" className={ui.btn} /> : null}
            <Link href={`/affiliates/${invoice.affiliate_id}`} className={ui.btn}>
              Open affiliate
            </Link>
            <Link href="/invoices" className={ui.btn}>
              All invoices
            </Link>
            <DeleteRecordButton
              resource="invoices"
              id={invoice.id}
              name={invoice.invoice_reference ?? invoice.id.slice(0, 8)}
              kind="invoice"
              redirectTo="/invoices"
            />
          </div>
        </header>

        {query.error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Couldn&apos;t save</b>
            <span>{query.error}</span>
          </div>
        ) : null}
        {query.reviewed ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            Review saved.
          </p>
        ) : null}

        <ol className={styles.stepper} aria-label="Invoice lifecycle">
          {steps.map((step) => (
            <li key={step.key} className={`${styles.step} ${STEP_CLASS[step.state] ? styles[STEP_CLASS[step.state]] : ''}`} aria-current={step.state === 'current' ? 'step' : undefined}>
              {step.label}
            </li>
          ))}
        </ol>

        <div className={ui.split}>
          <div className={ui.col}>
            <section className={ui.card} aria-labelledby="inv-summary">
              <h2 className={ui.cardTitle} id="inv-summary">
                Settlement · {periodLabel(invoice.period_start)}
              </h2>
              <div className={styles.money}>
                <div>
                  <span>Settlement amount</span>
                  <b>{formatMoney(invoice.amount, invoice.currency)}</b>
                </div>
                <div>
                  <span>Approved</span>
                  <b>{invoice.approved_amount != null ? formatMoney(invoice.approved_amount, invoice.currency) : '—'}</b>
                </div>
                <div>
                  <span>Ledger events</span>
                  <b>{invoice.ledger_event_count ?? 0}</b>
                </div>
              </div>
              {reconciliation.ok ? (
                <p className={`${styles.rec} ${styles.recOk}`}>
                  <b>Reconciled</b>
                  <span>
                    Ledger total {formatMoney(reconciliation.expected, invoice.currency)} across {reconciliation.event_count} event(s).
                  </span>
                </p>
              ) : (
                <p className={`${styles.rec} ${styles.recBad}`}>
                  <b>Reconciliation issue</b>
                  <span>
                    {reconciliation.error}
                    {reconciliation.expected != null ? ` Ledger total ${formatMoney(reconciliation.expected, invoice.currency)}.` : ''}
                  </span>
                </p>
              )}
              <dl className={ui.kv}>
                <dt>Affiliate</dt>
                <dd>{name}</dd>
                <dt>Currency</dt>
                <dd>{invoice.currency}</dd>
                <dt>Generated</dt>
                <dd>{formatAffiliateDateTime(invoice.created_at, timezone)}</dd>
                <dt>Updated</dt>
                <dd>{formatAffiliateDateTime(invoice.updated_at, timezone)}</dd>
                <dt>Payment date</dt>
                <dd>{invoice.payment_date ?? '—'}</dd>
                <dt>Payment reference</dt>
                <dd className={ui.mono}>{invoice.payment_reference ?? '—'}</dd>
              </dl>
              {invoice.rejection_reason ? (
                <p className={styles.callout}>
                  <b>Rejection reason:</b> {invoice.rejection_reason}
                </p>
              ) : null}
              {invoice.notes ? (
                <p className={styles.callout}>
                  <b>Notes:</b> {invoice.notes}
                </p>
              ) : null}
            </section>

            <section className={ui.card} aria-labelledby="inv-docs">
              <div className={ui.cardHead}>
                <h2 className={ui.cardTitle} id="inv-docs">
                  Documents
                </h2>
                <span className={ui.cardNote}>Private · owner and admins only</span>
              </div>
              {documents.length === 0 ? (
                <div className={ui.emptySm}>
                  <b>No documents</b>
                  <p>Affiliate has not uploaded a tax invoice yet.</p>
                </div>
              ) : (
                <ul className={styles.docs} aria-label="Uploaded invoice documents">
                  {documents.map((doc) => (
                    <li key={doc.id} className={styles.doc}>
                      <span aria-hidden="true">{fileExt(doc.filename)}</span>
                      <span>
                        <b>{doc.filename}</b>
                        <span className={ui.sub}>
                          {' '}
                          · {doc.content_type} · {fileSize(doc.byte_size)} · uploaded {formatAffiliateDate(doc.created_at, timezone)}
                        </span>
                      </span>
                      <code className={`${ui.mono} ${ui.sub}`} style={{ overflowWrap: 'anywhere' }}>
                        {doc.storage_path}
                      </code>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={ui.card} aria-labelledby="inv-hist">
              <h2 className={ui.cardTitle} id="inv-hist">
                Payment history
              </h2>
              {payment_history.length === 0 ? (
                <div className={ui.emptySm}>
                  <b>No payment history</b>
                  <p>No status changes yet.</p>
                </div>
              ) : (
                <ul className={styles.hist} aria-label="Payment status history">
                  {payment_history.map((row) => (
                    <li key={row.id} className={styles.histRow}>
                      <span className={ui.sub}>{formatAffiliateDateTime(row.created_at, timezone)}</span>
                      <span>
                        {statusLabel(row.from_status)} → <b>{statusLabel(row.to_status)}</b>
                      </span>
                      {row.payment_date || row.payment_reference ? (
                        <span className={ui.sub}>
                          {row.payment_date ? `Date ${row.payment_date}` : ''}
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
          </div>

          <div className={ui.col}>
            {actionCard}
            <Link href="/payments" className={ui.cardLink}>
              All payments →
            </Link>
          </div>
        </div>
      </div>
    </ClearAdminShell>
  );
}
