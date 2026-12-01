'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/whatsapp/messaging.module.css';
import { OUTCOME_TONE, explainReason, outcomeLabel } from '@/lib/whatsapp/notification-log-view';
import { DeleteRecordButton } from '@/components/delete-record-button';

export type LogRow = {
  id: string;
  when: string;
  day: string;
  time: string;
  affiliateName: string;
  event_type: string;
  event_id: string | null;
  template_id: string | null;
  queue_id: string | null;
  attempt: number;
  outcome: string;
  phone: string | null;
  error: string | null;
  request: string;
  response: string;
};

export type RelatedAttempt = { id: string; attempt: number; outcome: string; error: string | null; when: string };

function Pill({ outcome }: { outcome: string }) {
  return <span className={`${ui.pill} ${ui[OUTCOME_TONE[outcome] ?? 'tone-archived']}`}>{outcomeLabel(outcome)}</span>;
}

/** Notification logs with a details drawer: explanation, attempts for the same message, redacted payloads. */
export function NotificationLogsTable({ rows, related }: { rows: LogRow[]; related: Record<string, RelatedAttempt[]> }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const selected = rows.find((row) => row.id === selectedId) ?? null;
  const byId = new Map(rows.map((row) => [row.id, row]));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selected && !dialog.open) dialog.showModal();
    if (!selected && dialog.open) dialog.close();
  }, [selected]);

  const open = (id: string) => {
    if (window.getSelection()?.toString()) return;
    setSelectedId(id);
  };
  const close = () => dialogRef.current?.close();
  const attempts = selected?.queue_id ? related[selected.queue_id] ?? [] : [];
  const explanation = selected ? explainReason(selected.error) : null;

  return (
    <>
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <caption className="afx-visually-hidden">WhatsApp notification logs</caption>
          <colgroup>
            <col style={{ width: '13%' }} />
            <col className={ui.colContact} style={{ width: '16%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '76px' }} />
            <col style={{ width: '116px' }} />
            <col className={ui.colCreated} style={{ width: '10%' }} />
            <col style={{ width: '24%' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col" className={ui.colContact}>
                Affiliate
              </th>
              <th scope="col">Event</th>
              <th scope="col">Attempt</th>
              <th scope="col">Outcome</th>
              <th scope="col" className={ui.colCreated}>
                Phone
              </th>
              <th scope="col">Error / reason</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={row.id === selectedId ? ui.rowActive : undefined} onClick={() => open(row.id)}>
                <td>
                  <button
                    type="button"
                    className={ui.rowButton}
                    aria-haspopup="dialog"
                    aria-label={`Details for ${row.event_type} attempt ${row.attempt} at ${row.when}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      setSelectedId(row.id);
                    }}
                  >
                    <span className={styles.cellStack}>
                      <b>{row.time}</b>
                      <span className={ui.sub}>{row.day}</span>
                    </span>
                  </button>
                </td>
                <td className={ui.colContact}>
                  <span className={ui.ellipsis}>{row.affiliateName}</span>
                </td>
                <td>
                  <span className={styles.cellStack}>
                    <b className={`${ui.mono} ${ui.ellipsis}`}>{row.event_type}</b>
                    {row.event_id ? <span className={`${ui.sub} ${ui.mono} ${ui.ellipsis}`}>{row.event_id}</span> : null}
                  </span>
                </td>
                <td className={ui.mono}>#{row.attempt}</td>
                <td>
                  <Pill outcome={row.outcome} />
                </td>
                <td className={`${ui.colCreated} ${ui.mono}`}>{row.phone ?? '—'}</td>
                <td>
                  <span className={`${ui.ellipsis} ${row.outcome === 'failed' || row.outcome === 'dead_letter' ? styles.err : ui.sub}`} title={row.error ?? undefined}>
                    {row.error ?? '—'}
                  </span>
                  <DeleteRecordButton resource="message-logs" id={row.id} name={row.event_type} kind="message log" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className={ui.cards} aria-label="WhatsApp notification logs">
        {rows.map((row) => (
          <li key={row.id}>
            <button type="button" className={ui.mCard} style={{ width: '100%', font: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer' }} onClick={() => setSelectedId(row.id)} aria-haspopup="dialog">
              <span className={ui.mCardTop}>
                <b className={ui.mono}>{row.event_type}</b>
                <Pill outcome={row.outcome} />
              </span>
              <span className={ui.sub}>
                {row.affiliateName} · #{row.attempt} · {row.phone ?? 'no phone'}
              </span>
              <span className={ui.sub}>{row.when}</span>
              {row.error ? <span className={`${ui.sub} ${ui.ellipsis}`}>{row.error}</span> : null}
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        className={ui.drawer}
        aria-labelledby="nl-drawer-title"
        onClose={(event) => {
          if (event.target === event.currentTarget) setSelectedId(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        {selected ? (
          <div className={ui.drawerInner}>
            <div className={ui.drawerHead}>
              <div className={ui.drawerTitle}>
                <span className={ui.eyebrow}>
                  Log · <span className={ui.mono}>{selected.id.slice(0, 8)}</span>
                </span>
                <h2 id="nl-drawer-title">
                  {selected.event_type} · attempt #{selected.attempt}
                </h2>
                <span className={ui.muted}>
                  {selected.affiliateName} · {selected.when}
                </span>
              </div>
              <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={close} autoFocus>
                Close
              </button>
            </div>
            <div className={ui.titleRow}>
              <Pill outcome={selected.outcome} />
              {selected.error ? <span className={ui.sub}>{selected.error}</span> : null}
            </div>
            {explanation ? <p className={styles.explain}>{explanation}</p> : null}
            {(selected.outcome === 'failed' || selected.outcome === 'dead_letter') && !explanation ? (
              <p className={`${styles.explain} ${styles.explainBad}`}>
                {selected.outcome === 'dead_letter'
                  ? 'All attempts failed; the queue item was dead-lettered and won’t be retried.'
                  : 'The provider call failed; the worker retries with backoff (30 s → 2 min → 8 min → 32 min).'}
              </p>
            ) : null}
            <dl className={ui.kv}>
              <dt>Event ID</dt>
              <dd className={ui.mono}>{selected.event_id ?? '—'}</dd>
              <dt>Queue item</dt>
              <dd className={ui.mono}>{selected.queue_id ?? '—'}</dd>
              <dt>Template</dt>
              <dd className={ui.mono}>{selected.template_id ?? '—'}</dd>
              <dt>Phone</dt>
              <dd className={ui.mono}>{selected.phone ?? '—'}</dd>
            </dl>
            {attempts.length ? (
              <div className={styles.section}>
                <span className={styles.sectionTitle}>ATTEMPTS FOR THIS MESSAGE</span>
                <div className={styles.attempts}>
                  {attempts.map((attempt) => {
                    const here = byId.has(attempt.id);
                    return (
                      <button
                        key={attempt.id}
                        type="button"
                        className={styles.attempt}
                        aria-current={attempt.id === selected.id ? 'true' : undefined}
                        disabled={!here}
                        title={here ? undefined : 'Not on this page'}
                        onClick={() => setSelectedId(attempt.id)}
                      >
                        <b className={ui.mono}>#{attempt.attempt}</b>
                        <Pill outcome={attempt.outcome} />
                        <span className={`${ui.sub} ${ui.ellipsis}`}>{attempt.error ?? ''}</span>
                        <span className={ui.sub}>{attempt.when}</span>
                      </button>
                    );
                  })}
                </div>
                <span className={ui.note}>Retries back off 30 s → 2 min → 8 min → 32 min; after the last attempt the item is dead-lettered.</span>
              </div>
            ) : null}
            <div className={styles.section}>
              <span className={styles.sectionTitle}>REQUEST (REDACTED)</span>
              <pre className={styles.pre}>{selected.request}</pre>
            </div>
            <div className={styles.section}>
              <span className={styles.sectionTitle}>RESPONSE (REDACTED)</span>
              <pre className={styles.pre}>{selected.response}</pre>
            </div>
            <div className={ui.drawerActions}>
              <DeleteRecordButton resource="message-logs" id={selected.id} name={selected.event_type} kind="message log" />
              <Link className={ui.btn} href="/whatsapp">
                WhatsApp setup
              </Link>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
