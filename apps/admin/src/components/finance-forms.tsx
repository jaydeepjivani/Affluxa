'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { canTransitionPaymentStatus, validateApproveRejectInput, validatePaymentUpdateInput, type PaymentStatus } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/invoices/finance.module.css';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';
import { formatMoney } from '@/lib/format';
import { nextPaymentStatuses, statusLabel } from '@/lib/finance/finance-view';

type Action = (formData: FormData) => Promise<void>;

function Submit({ label, disabled = false }: { label: string; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending || disabled}>
      {pending ? 'Saving…' : label}
    </button>
  );
}

/** Calls onDone when a submission finishes (pending true → false). */
function SettleWatcher({ onDone }: { onDone: () => void }) {
  const { pending } = useFormStatus();
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !pending) onDone();
    was.current = pending;
  }, [pending, onDone]);
  return null;
}

/**
 * Payment update for one approved invoice: posts invoice_id, payment_status,
 * payment_date, payment_reference and note to updatePaymentAction as before.
 * Only the statuses the server accepts next are offered.
 */
export function PaymentUpdateForm({
  action,
  invoiceId,
  current,
  defaults = {},
  onDone,
  idPrefix = 'pu',
}: {
  action: Action;
  invoiceId: string;
  current: PaymentStatus | null;
  defaults?: { date?: string | null; reference?: string | null };
  onDone?: () => void;
  idPrefix?: string;
}) {
  const options = nextPaymentStatuses(current);
  const [status, setStatus] = useState<PaymentStatus | ''>(options[0] ?? '');
  const [date, setDate] = useState(defaults.date ?? '');
  const [reference, setReference] = useState(defaults.reference ?? '');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const noop = useCallback(() => undefined, []);

  if (!options.length) {
    return <p className={ui.note}>No further payment changes are possible{current === 'paid' ? ': paid is final.' : '.'}</p>;
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const fd = new FormData(event.currentTarget);
    const input = {
      payment_status: String(fd.get('payment_status') || ''),
      payment_date: String(fd.get('payment_date') || '') || null,
      payment_reference: String(fd.get('payment_reference') || '') || null,
      note: String(fd.get('note') || '') || null,
    };
    const parsed = validatePaymentUpdateInput(input);
    const move = parsed.ok ? canTransitionPaymentStatus(current, parsed.value.payment_status) : null;
    const problem = !parsed.ok ? parsed.error : move && !move.ok ? move.error : null;
    if (problem) {
      event.preventDefault();
      setError(problem);
    }
  }

  return (
    <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.col}>
      <SettleWatcher onDone={onDone ?? noop} />
      <input type="hidden" name="invoice_id" value={invoiceId} />
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>
          Now <b>{statusLabel(current)}</b> · move to
        </legend>
        <div className={styles.segmented}>
          {options.map((option) => (
            <label key={option}>
              <input
                type="radio"
                name="payment_status"
                value={option}
                checked={status === option}
                onChange={() => {
                  setStatus(option);
                  setError(null);
                }}
              />
              {statusLabel(option)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className={ui.grid2}>
        <label className={ui.field} htmlFor={`${idPrefix}-date`}>
          Payment date{status === 'paid' ? ' *' : ''}
          <input
            id={`${idPrefix}-date`}
            name="payment_date"
            type="date"
            required={status === 'paid'}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setError(null);
            }}
            className={ui.input}
          />
        </label>
        <label className={ui.field} htmlFor={`${idPrefix}-ref`}>
          Payment reference
          <input id={`${idPrefix}-ref`} name="payment_reference" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="SEPA-…" className={`${ui.input} ${ui.inputMono}`} />
        </label>
      </div>
      <label className={ui.field} htmlFor={`${idPrefix}-note`}>
        Note
        <input id={`${idPrefix}-note`} name="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Shown to the affiliate as the payment note" className={ui.input} />
      </label>
      {error ? (
        <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
          <b>Couldn&apos;t update:</b>
          <span>{error}</span>
        </p>
      ) : null}
      <div className={ui.formFoot}>
        <Submit label={status ? `Mark ${statusLabel(status).toLowerCase()}` : 'Update payment'} />
        {status === 'paid' ? <span className={`${ui.note} ${ui.pushRight}`}>Marking paid also moves the invoice to Paid.</span> : null}
      </div>
    </form>
  );
}

const QUICK_REASONS = ['Amount doesn’t match the settlement statement.', 'Missing VAT number or company details.', 'Wrong period on the invoice.', 'Document is unreadable — please re-upload.'];

/**
 * Approve or reject an uploaded invoice. Posts invoice_id, action, approved_amount,
 * rejection_reason, notes, allow_discrepancy and discrepancy_reason to
 * reviewInvoiceAction as before; checked with validateApproveRejectInput first.
 */
export function InvoiceReviewForm({
  action,
  invoiceId,
  amount,
  currency,
  notes,
  ledgerExpected,
}: {
  action: Action;
  invoiceId: string;
  amount: number;
  currency: string;
  notes: string | null;
  /** Ledger total for the period, when reconciliation succeeded. */
  ledgerExpected: number | null;
}) {
  const [decision, setDecision] = useState<'approve' | 'reject'>('approve');
  const [approved, setApproved] = useState(String(amount));
  const [allow, setAllow] = useState(false);
  const [discReason, setDiscReason] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState(notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const approvedNumber = Number(approved);
  const differs = ledgerExpected == null || (approved.trim() !== '' && Number.isFinite(approvedNumber) && Math.abs(approvedNumber - ledgerExpected) >= 0.005);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const fd = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = { action: fd.get('action'), notes: String(fd.get('notes') || '') || null };
    if (payload.action === 'reject') payload.rejection_reason = String(fd.get('rejection_reason') || '');
    const raw = fd.get('approved_amount');
    if (raw != null && String(raw).trim() !== '') payload.approved_amount = Number(raw);
    if (fd.get('allow_discrepancy') === 'on') {
      payload.allow_discrepancy = true;
      payload.discrepancy_reason = String(fd.get('discrepancy_reason') || '');
    }
    const parsed = validateApproveRejectInput(payload);
    if (!parsed.ok) {
      event.preventDefault();
      setError(parsed.error);
    }
  }

  const clear = () => setError(null);

  return (
    <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.col}>
      <input type="hidden" name="invoice_id" value={invoiceId} />
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Decision</legend>
        <div className={styles.segmented}>
          {(['approve', 'reject'] as const).map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="action"
                value={value}
                checked={decision === value}
                onChange={() => {
                  setDecision(value);
                  clear();
                }}
              />
              {value === 'approve' ? 'Approve' : 'Reject'}
            </label>
          ))}
        </div>
      </fieldset>
      {decision === 'approve' ? (
        <>
          <label className={ui.field} htmlFor="rv-amount">
            Approved amount ({currency})
            <input
              id="rv-amount"
              name="approved_amount"
              type="number"
              step="0.01"
              min="0"
              value={approved}
              onChange={(e) => {
                setApproved(e.target.value);
                clear();
              }}
              className={`${ui.input} ${ui.inputMono}`}
            />
            <span className={ui.fieldHint}>
              {ledgerExpected != null ? `Ledger total ${formatMoney(ledgerExpected, currency)}.` : 'The ledger couldn’t be reconciled for this period.'}
            </span>
          </label>
          {differs ? (
            <div className={styles.warn}>
              <b>{ledgerExpected == null ? 'Ledger not reconciled.' : 'Differs from the ledger.'}</b>{' '}
              {ledgerExpected == null
                ? 'Approving may need an explicit discrepancy.'
                : `Approving ${formatMoney(Number.isFinite(approvedNumber) ? approvedNumber : 0, currency)} vs ${formatMoney(ledgerExpected, currency)} needs an explicit discrepancy.`}
            </div>
          ) : null}
          <label className={styles.check}>
            <input
              type="checkbox"
              name="allow_discrepancy"
              checked={allow}
              onChange={(e) => {
                setAllow(e.target.checked);
                clear();
              }}
            />
            Allow amount discrepancy vs ledger
            <small>Recorded with the reason below.</small>
          </label>
          {allow ? (
            <label className={ui.field} htmlFor="rv-disc">
              Discrepancy reason *
              <input id="rv-disc" name="discrepancy_reason" required value={discReason} onChange={(e) => { setDiscReason(e.target.value); clear(); }} placeholder="e.g. 2 leads reversed after close" className={ui.input} />
            </label>
          ) : null}
        </>
      ) : (
        <>
          <label className={ui.field} htmlFor="rv-reason">
            <span className={ui.fieldLabel}>
              Rejection reason * <span className={ui.fieldHint}>· shown to the affiliate</span>
            </span>
            <textarea id="rv-reason" name="rejection_reason" rows={3} required value={reason} onChange={(e) => { setReason(e.target.value); clear(); }} placeholder="What needs to change on the invoice" className={`${ui.input} ${ui.textarea}`} />
          </label>
          <div className={styles.quick}>
            {QUICK_REASONS.map((text) => (
              <button key={text} type="button" onClick={() => { setReason(text); clear(); }}>
                {text}
              </button>
            ))}
          </div>
        </>
      )}
      <label className={ui.field} htmlFor="rv-notes">
        Notes
        <input id="rv-notes" name="notes" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Internal note (optional)" className={ui.input} />
      </label>
      {error ? (
        <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
          <b>Couldn&apos;t submit:</b>
          <span>{error}</span>
        </p>
      ) : null}
      <div className={ui.formFoot}>
        <Submit label={decision === 'approve' ? 'Approve invoice' : 'Reject invoice'} />
        <span className={`${ui.note} ${ui.pushRight}`}>Approving sets payment to pending. Audited as invoice.review.</span>
      </div>
    </form>
  );
}
