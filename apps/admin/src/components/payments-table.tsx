'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import type { PaymentStatus } from '@affluxa/shared';
import { DateTimePicker } from '@affluxa/ui';
import ui from '@/app/clear-ui.module.css';
import { DeleteRecordButton } from '@/components/delete-record-button';
import styles from '@/app/invoices/finance.module.css';
import { INVOICE_STATUS_TONE, PAYMENT_STATUS_TONE, nextPaymentStatuses, statusLabel } from '@/lib/finance/finance-view';
import { PaymentUpdateForm } from '@/components/finance-forms';

type Action = (formData: FormData) => Promise<void>;
type HistoryItem = { id: string; created_at: string; from: string | null; to: string; date: string | null; reference: string | null; note: string | null };

export type PaymentRow = {
  id: string;
  reference: string;
  affiliateName: string;
  period: string;
  amount: string;
  invoiceStatus: string;
  paymentStatus: PaymentStatus | null;
  date: string | null;
  paymentReference: string | null;
  note: string | null;
  /** Payment can change (approved invoice with a valid next status). */
  editable: boolean;
};

function BatchButton({ status, label, disabled }: { status: string; label: string; disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name="payment_status" value={status} className={status === 'paid' ? ui.btnPrimary : ui.btn} disabled={pending || disabled}>
      {label}
    </button>
  );
}

/** Clears the batch selection once a batch submission finishes. */
function BatchSettle({ onDone }: { onDone: () => void }) {
  const { pending } = useFormStatus();
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !pending) onDone();
    was.current = pending;
  }, [pending, onDone]);
  return null;
}

function when(iso: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: timezone }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

/** Payment records with batch "Mark processing / paid" and a per-row update drawer. */
export function PaymentsTable({
  rows,
  timezone,
  updateAction,
  batchAction,
  loadHistory,
}: {
  rows: PaymentRow[];
  timezone: string;
  updateAction: Action;
  batchAction: Action;
  loadHistory: (invoiceId: string) => Promise<{ ok: true; items: HistoryItem[] } | { ok: false }>;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [reference, setReference] = useState('');
  const [date, setDate] = useState('');
  const [batchError, setBatchError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [history, setHistory] = useState<{ id: string; items: HistoryItem[] | null } | null>(null);
  const [, startTransition] = useTransition();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const open = rows.find((r) => r.id === openId) ?? null;
  const selectable = rows.filter((r) => r.editable);
  const selectedRows = rows.filter((r) => selected.includes(r.id));
  const canTo = (status: PaymentStatus) => selectedRows.filter((r) => nextPaymentStatuses(r.paymentStatus).includes(status));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function show(row: PaymentRow) {
    setOpenId(row.id);
    setHistory({ id: row.id, items: null });
    startTransition(async () => {
      const result = await loadHistory(row.id).catch(() => ({ ok: false as const }));
      setHistory({ id: row.id, items: result.ok ? result.items : [] });
    });
  }
  const close = useCallback(() => dialogRef.current?.close(), []);
  const resetBatch = useCallback(() => {
    setSelected([]);
    setReference('');
    setDate('');
    setBatchError(null);
  }, []);

  function onBatch(event: FormEvent<HTMLFormElement>) {
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (submitter?.value === 'paid' && !date) {
      event.preventDefault();
      setBatchError('payment_date is required when marking paid.');
    }
  }

  return (
    <>
      {selected.length ? (
        <form action={batchAction} onSubmit={onBatch} className={styles.batch} aria-label="Batch payment update">
          <BatchSettle onDone={resetBatch} />
          {selected.map((id) => (
            <input key={id} type="hidden" name="invoice_ids" value={id} />
          ))}
          <b>{selected.length} selected</b>
          <input
            name="payment_reference"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            aria-label="Batch payment reference"
            placeholder="Batch reference, e.g. SEPA batch 2611-B"
            className={`${ui.input} ${ui.inputMono}`}
            style={{ flex: '1 1 220px' }}
          />
          <DateTimePicker
            label="Payment date"
            name="payment_date"
            mode="date"
            value={date}
            onChange={(next) => {
              setDate(next);
              setBatchError(null);
            }}
            aria-label="Payment date"
            className={styles.batchDate}
          />
          <BatchButton status="processing" label={`Mark processing (${canTo('processing').length})`} disabled={!canTo('processing').length} />
          <BatchButton status="paid" label={`Mark paid (${canTo('paid').length})`} disabled={!canTo('paid').length} />
          <button type="button" className={ui.btn} onClick={() => setSelected([])}>
            Clear
          </button>
          {batchError ? (
            <span className={ui.fieldError} role="alert" style={{ flexBasis: '100%' }}>
              {batchError}
            </span>
          ) : (
            <span className={ui.sub} style={{ flexBasis: '100%' }}>
              Leave reference or date blank to keep each invoice&apos;s own. Rows that can&apos;t move to the chosen status are skipped and reported.
            </span>
          )}
        </form>
      ) : null}

      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <caption className="afx-visually-hidden">Payment records</caption>
          <colgroup>
            <col className={styles.selectCell} />
            <col style={{ width: '17%' }} />
            <col style={{ width: '15%' }} />
            <col className={ui.colCreated} style={{ width: '9%' }} />
            <col style={{ width: '12%' }} />
            <col className={ui.colContact} style={{ width: '112px' }} />
            <col style={{ width: '104px' }} />
            <col style={{ width: '10%' }} />
            <col className={ui.colContact} style={{ width: '14%' }} />
            <col style={{ width: '84px' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className={styles.selectCell}>
                <input
                  type="checkbox"
                  aria-label="Select all payable"
                  checked={selectable.length > 0 && selectable.every((r) => selected.includes(r.id))}
                  disabled={!selectable.length}
                  onChange={(e) => setSelected(e.target.checked ? selectable.map((r) => r.id) : [])}
                />
              </th>
              <th scope="col">Reference</th>
              <th scope="col">Affiliate</th>
              <th scope="col" className={ui.colCreated}>
                Period
              </th>
              <th scope="col">Amount</th>
              <th scope="col" className={ui.colContact}>
                Invoice
              </th>
              <th scope="col">Payment</th>
              <th scope="col">Date</th>
              <th scope="col" className={ui.colContact}>
                Reference · note
              </th>
              <th scope="col">
                <span className="afx-visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={selected.includes(row.id) || openId === row.id ? ui.rowActive : undefined}>
                <td className={styles.selectCell}>
                  {row.editable ? (
                    <input
                      type="checkbox"
                      aria-label={`Select ${row.reference}`}
                      checked={selected.includes(row.id)}
                      onChange={(e) => setSelected(e.target.checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))}
                    />
                  ) : (
                    <span className={ui.muted} aria-hidden="true">
                      —
                    </span>
                  )}
                </td>
                <td>
                  <Link href={`/invoices/${row.id}`} className={styles.refLink}>
                    {row.reference}
                  </Link>
                </td>
                <td>
                  <b className={ui.ellipsis}>{row.affiliateName}</b>
                </td>
                <td className={`${ui.colCreated} ${ui.sub}`}>{row.period}</td>
                <td>
                  <b>{row.amount}</b>
                </td>
                <td className={ui.colContact}>
                  <span className={`${ui.pill} ${ui[INVOICE_STATUS_TONE[row.invoiceStatus] ?? 'tone-archived']}`}>{statusLabel(row.invoiceStatus)}</span>
                </td>
                <td>
                  {row.paymentStatus ? (
                    <span className={`${ui.pill} ${ui[PAYMENT_STATUS_TONE[row.paymentStatus] ?? 'tone-archived']}`}>{statusLabel(row.paymentStatus)}</span>
                  ) : (
                    <span className={ui.muted}>—</span>
                  )}
                </td>
                <td className={ui.sub}>{row.date ?? '—'}</td>
                <td className={ui.colContact}>
                  <span className={styles.cellStack}>
                    <span className={`${ui.mono} ${ui.ellipsis}`}>{row.paymentReference ?? '—'}</span>
                    {row.note ? <span className={`${ui.sub} ${ui.ellipsis}`} title={row.note}>{row.note}</span> : null}
                  </span>
                </td>
                <td className={ui.num}>
                  <span className={ui.actionCluster}>
                    <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={() => show(row)} aria-haspopup="dialog" aria-label={`${row.editable ? 'Update' : 'View'} payment ${row.reference}`}>
                      {row.editable ? 'Update' : 'View'}
                    </button>
                    <DeleteRecordButton resource="payments" id={row.id} name={row.reference} kind="payment" />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className={ui.cards} aria-label="Payment records">
        {rows.map((row) => (
          <li key={row.id} className={ui.mCard}>
            <span className={ui.mCardTop}>
              <b>{row.affiliateName}</b>
              {row.paymentStatus ? (
                <span className={`${ui.pill} ${ui[PAYMENT_STATUS_TONE[row.paymentStatus] ?? 'tone-archived']}`}>{statusLabel(row.paymentStatus)}</span>
              ) : null}
            </span>
            <span className={`${ui.sub} ${ui.mono}`}>{row.reference}</span>
            <span className={ui.sub}>
              {row.period} · <b>{row.amount}</b>
              {row.date ? ` · ${row.date}` : ''}
            </span>
            <span className={styles.cellStack} style={{ flexDirection: 'row', gap: 8 }}>
              {row.editable ? (
                <label className={ui.sub} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  <input type="checkbox" checked={selected.includes(row.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))} />
                  Select
                </label>
              ) : null}
              <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={() => show(row)}>
                {row.editable ? 'Update' : 'View'}
              </button>
            </span>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        className={ui.drawer}
        aria-labelledby="pay-drawer-title"
        onClose={(event) => {
          if (event.target === event.currentTarget) setOpenId(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        {open ? (
          <div className={ui.drawerInner}>
            <div className={ui.drawerHead}>
              <div className={ui.drawerTitle}>
                <span className={ui.eyebrow}>
                  <span className={ui.mono}>{open.reference}</span>
                </span>
                <h2 id="pay-drawer-title">{open.affiliateName}</h2>
                <span className={ui.muted}>{open.period} settlement</span>
              </div>
              <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={close} autoFocus>
                Close
              </button>
            </div>
            <dl className={ui.kv}>
              <dt>Approved amount</dt>
              <dd>
                <b>{open.amount}</b>
              </dd>
              <dt>Payment</dt>
              <dd>{statusLabel(open.paymentStatus)}</dd>
              <dt>Date · reference</dt>
              <dd>
                {open.date ?? '—'} · <span className={ui.mono}>{open.paymentReference ?? '—'}</span>
              </dd>
            </dl>
            {open.paymentStatus === 'paid' ? (
              <div className={styles.paidBox}>
                <span>
                  <b>Paid{open.date ? ` on ${open.date}` : ''}</b>
                  {open.paymentReference ? ` · ${open.paymentReference}` : ''}
                </span>
                <span className={ui.sub}>Paid is final. Corrections go into next month&apos;s settlement.</span>
              </div>
            ) : open.editable ? (
              <PaymentUpdateForm
                key={open.id}
                action={updateAction}
                invoiceId={open.id}
                current={open.paymentStatus}
                defaults={{ date: open.date, reference: open.paymentReference }}
                onDone={close}
                idPrefix="pay-drawer"
              />
            ) : (
              <p className={ui.note}>Payment status can only be updated for approved invoices.</p>
            )}
            <div className={styles.cellStack}>
              <h3 className={ui.cardTitle}>History</h3>
              {!history || history.id !== open.id || history.items == null ? (
                <p className={ui.note}>Loading…</p>
              ) : history.items.length === 0 ? (
                <p className={ui.note}>No status changes yet.</p>
              ) : (
                <ul className={styles.hist}>
                  {history.items.map((item) => (
                    <li key={item.id} className={styles.histRow}>
                      <span className={ui.sub}>{when(item.created_at, timezone)}</span>
                      <span>
                        {statusLabel(item.from)} → <b>{statusLabel(item.to)}</b>
                      </span>
                      {item.date || item.reference ? (
                        <span className={ui.sub}>
                          {[item.date ? `Date ${item.date}` : null, item.reference ? `Ref ${item.reference}` : null].filter(Boolean).join(' · ')}
                        </span>
                      ) : null}
                      {item.note ? <span className={ui.sub}>{item.note}</span> : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className={ui.drawerActions}>
              <Link className={ui.btn} href={`/invoices/${open.id}`}>
                Open invoice
              </Link>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
