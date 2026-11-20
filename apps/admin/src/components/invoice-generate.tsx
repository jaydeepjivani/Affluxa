'use client';

import { useEffect, useRef, useState, useTransition, type RefObject } from 'react';
import { useFormStatus } from 'react-dom';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/invoices/finance.module.css';
import { formatMoney } from '@/lib/format';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';
import { statusLabel } from '@/lib/finance/finance-view';

type Ref = { id: string; name: string };
type PreviewRow = { affiliate_id: string; event_count: number; gross_amount: number; currency: string; existing_invoice_status: string | null };
type PreviewInput = { year: number; month: number; timezone: string; currency: string; affiliate_ids?: string[]; force_regenerate: boolean };

const REGENERATABLE = ['draft', 'awaiting_upload'];

/** Closes the dialog once the generate submission finishes, so the result banner is visible. */
function CloseOnSettle({ dialogRef }: { dialogRef: RefObject<HTMLDialogElement | null> }) {
  const { pending } = useFormStatus();
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !pending) dialogRef.current?.close();
    was.current = pending;
  }, [pending, dialogRef]);
  return null;
}

function GenerateButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending || disabled}>
      {pending ? 'Generating…' : 'Generate invoices'}
    </button>
  );
}

/**
 * "Generate invoices" dialog. Posts year, month, timezone, currency, affiliate_ids
 * (comma-separated, blank = all) and force_regenerate to generateInvoicesAction as
 * before; "Preview" shows what would be created or skipped first (read-only).
 */
export function InvoiceGenerate({
  action,
  previewAction,
  months,
  affiliates,
  timezones,
}: {
  action: (formData: FormData) => Promise<void>;
  previewAction: (input: PreviewInput) => Promise<{ ok: true; rows: PreviewRow[] } | { ok: false; error: string }>;
  /** Selectable months, newest first; the first one is the default. */
  months: Array<{ year: number; month: number; key: string; label: string; open?: boolean }>;
  affiliates: Ref[];
  timezones: string[];
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [period, setPeriod] = useState(months[0]?.key ?? 'other');
  const [customYear, setCustomYear] = useState(String(months[0]?.year ?? new Date().getUTCFullYear()));
  const [customMonth, setCustomMonth] = useState(String(months[0]?.month ?? 1));
  const [timezone, setTimezone] = useState('UTC');
  const [currency, setCurrency] = useState('USD');
  const [picked, setPicked] = useState<string[]>([]);
  const [idsText, setIdsText] = useState('');
  const [force, setForce] = useState(false);
  const [preview, setPreview] = useState<{ ok: true; rows: PreviewRow[] } | { ok: false; error: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const custom = period === 'other';
  const selected = custom
    ? { year: Number(customYear), month: Number(customMonth), key: 'other', label: `${customYear}-${String(customMonth).padStart(2, '0')}`, open: false }
    : months.find((m) => m.key === period) ?? months[0];
  const names = new Map(affiliates.map((a) => [a.id, a.name]));
  const affiliateIds = affiliates.length ? picked : idsText.split(/[\s,]+/).filter(Boolean);

  const invalidate = () => setPreview(null);
  function runPreview() {
    startTransition(async () => {
      try {
        setPreview(
          await previewAction({
            year: selected.year,
            month: selected.month,
            timezone,
            currency,
            affiliate_ids: affiliateIds.length ? affiliateIds : undefined,
            force_regenerate: force,
          }),
        );
      } catch {
        setPreview({ ok: false, error: 'Preview failed. You can still generate.' });
      }
    });
  }

  const result = (row: PreviewRow) =>
    row.event_count === 0
      ? { text: 'Skip · no ledger events', cls: styles.resSkip }
      : row.existing_invoice_status
      ? force && REGENERATABLE.includes(row.existing_invoice_status)
        ? { text: 'Regenerate', cls: styles.resRegen }
        : { text: `Skip · ${statusLabel(row.existing_invoice_status)}`, cls: styles.resSkip }
      : { text: 'Create', cls: styles.resCreate };
  const rows = preview?.ok ? preview.rows : [];
  const creating = rows.filter((r) => !result(r).text.startsWith('Skip'));

  return (
    <>
      <button type="button" className={ui.btnPrimary} aria-haspopup="dialog" onClick={() => dialogRef.current?.showModal()}>
        Generate invoices
      </button>
      <dialog
        ref={dialogRef}
        className={ui.drawer}
        aria-labelledby="gen-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close();
        }}
      >
        <form action={action} onReset={keepControlledValues} className={ui.drawerInner}>
          <CloseOnSettle dialogRef={dialogRef} />
          <div className={ui.drawerHead}>
            <div className={ui.drawerTitle}>
              <h2 id="gen-title">Generate monthly invoices</h2>
              <span className={ui.muted}>Totals come from the payout ledger. Existing periods are skipped, never duplicated.</span>
            </div>
            <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={() => dialogRef.current?.close()}>
              Close
            </button>
          </div>
          {custom ? null : (
            <>
              <input type="hidden" name="year" value={selected?.year ?? ''} />
              <input type="hidden" name="month" value={selected?.month ?? ''} />
            </>
          )}
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Period</legend>
            <div className={styles.months}>
              {months.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  className={styles.month}
                  aria-pressed={period === m.key}
                  onClick={() => {
                    setPeriod(m.key);
                    invalidate();
                  }}
                >
                  <b>{m.label}</b>
                  <span className={ui.sub}>{m.open ? 'In progress' : 'Closed'}</span>
                </button>
              ))}
              <button
                type="button"
                className={styles.month}
                aria-pressed={custom}
                onClick={() => {
                  setPeriod('other');
                  invalidate();
                }}
              >
                <b>Other…</b>
                <span className={ui.sub}>Any year / month</span>
              </button>
            </div>
          </fieldset>
          {custom ? (
            <div className={ui.grid2}>
              <label className={ui.field} htmlFor="gen-year">
                Year
                <input id="gen-year" name="year" type="number" required value={customYear} onChange={(e) => { setCustomYear(e.target.value); invalidate(); }} className={ui.input} />
              </label>
              <label className={ui.field} htmlFor="gen-month">
                Month
                <input id="gen-month" name="month" type="number" min={1} max={12} required value={customMonth} onChange={(e) => { setCustomMonth(e.target.value); invalidate(); }} className={ui.input} />
              </label>
            </div>
          ) : null}
          {selected?.open ? (
            <p className={styles.warn}>
              <b>Period still open.</b> {selected.label} hasn&apos;t ended — amounts can still change. Use force regenerate later to refresh unreviewed invoices.
            </p>
          ) : null}
          <div className={ui.grid2}>
            <label className={ui.field} htmlFor="gen-tz">
              Timezone
              <input
                id="gen-tz"
                name="timezone"
                list="gen-tz-list"
                value={timezone}
                onChange={(e) => {
                  setTimezone(e.target.value);
                  invalidate();
                }}
                className={`${ui.input} ${ui.inputMono}`}
              />
              <datalist id="gen-tz-list">
                {timezones.map((tz) => (
                  <option key={tz} value={tz} />
                ))}
              </datalist>
            </label>
            <label className={ui.field} htmlFor="gen-cur">
              Currency
              <input
                id="gen-cur"
                name="currency"
                maxLength={3}
                value={currency}
                onChange={(e) => {
                  setCurrency(e.target.value.toUpperCase());
                  invalidate();
                }}
                className={`${ui.input} ${ui.inputMono}`}
              />
            </label>
          </div>
          {affiliates.length ? (
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>Affiliates · none selected = all affiliates</legend>
              <input type="hidden" name="affiliate_ids" value={picked.join(',')} />
              <div className={styles.toggles}>
                {affiliates.map((a) => {
                  const on = picked.includes(a.id);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      className={styles.toggle}
                      aria-pressed={on}
                      onClick={() => {
                        setPicked(on ? picked.filter((id) => id !== a.id) : [...picked, a.id]);
                        invalidate();
                      }}
                    >
                      <span aria-hidden="true">{on ? '✓' : '+'}</span>
                      {a.name}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ) : (
            <label className={ui.field} htmlFor="gen-ids">
              Affiliate IDs (optional, comma-separated)
              <input
                id="gen-ids"
                name="affiliate_ids"
                value={idsText}
                onChange={(e) => {
                  setIdsText(e.target.value);
                  invalidate();
                }}
                placeholder="Leave blank for all known affiliates"
                className={`${ui.input} ${ui.inputMono}`}
              />
            </label>
          )}
          <label className={styles.check}>
            <input
              type="checkbox"
              name="force_regenerate"
              checked={force}
              onChange={(e) => {
                setForce(e.target.checked);
                invalidate();
              }}
            />
            Force regenerate draft / awaiting_upload amounts
            <small>Uploaded, reviewed or paid invoices are never touched.</small>
          </label>

          <div className={ui.card} style={{ padding: 14 }}>
            <div className={ui.cardHead}>
              <h3 className={ui.cardTitle}>Preview · {selected?.label}</h3>
              <button type="button" className={`${ui.btn} ${ui.btnSm} ${ui.pushRight}`} onClick={runPreview} disabled={isPending}>
                {isPending ? 'Checking…' : preview ? 'Refresh preview' : 'Preview'}
              </button>
            </div>
            <div aria-live="polite">
              {!preview ? (
                <p className={ui.note}>Check what will be created or skipped before generating. Nothing is saved.</p>
              ) : !preview.ok ? (
                <p className={ui.fieldError}>{preview.error}</p>
              ) : preview.rows.every((row) => row.event_count === 0) ? (
                <p className={ui.note}>No ledger events for this period — nothing to generate.</p>
              ) : (
                <table className={styles.previewTable}>
                  <thead>
                    <tr>
                      <th scope="col">Affiliate</th>
                      <th scope="col">Events</th>
                      <th scope="col">Amount</th>
                      <th scope="col">Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => {
                      const r = result(row);
                      return (
                        <tr key={row.affiliate_id}>
                          <td>{names.get(row.affiliate_id) ?? `${row.affiliate_id.slice(0, 8)}…`}</td>
                          <td>{row.event_count}</td>
                          <td>{formatMoney(row.gross_amount, row.currency)}</td>
                          <td className={r.cls}>{r.text}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
            {preview?.ok && preview.rows.length ? <p className={ui.note}>{creating.length} invoice(s) will be created or regenerated.</p> : null}
          </div>
          <div className={ui.drawerActions}>
            <button type="button" className={ui.btn} onClick={() => dialogRef.current?.close()}>
              Cancel
            </button>
            <GenerateButton disabled={!selected} />
          </div>
        </form>
      </dialog>
    </>
  );
}
