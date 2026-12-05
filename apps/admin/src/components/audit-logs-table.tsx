'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { auditFieldLabel } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/audit-logs/audit-logs.module.css';
import { CopyButton } from '@/components/copy-button';
import { DeleteRecordButton } from '@/components/delete-record-button';

export type AuditRow = {
  id: string;
  day: string;
  time: string;
  full: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  resourceHref: string | null;
  resourcePage: string | null;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  correlationId: string | null;
  correlationHref: string | null;
  before: string | null;
  after: string | null;
  changes: Array<{ field: string; from: string; to: string }>;
  summary: string;
  metadata: string;
  metadataLine: string;
  redacted: number;
};

/** Audit events with a details drawer (before → after, formatted metadata, same-correlation events). */
export function AuditLogsTable({ rows }: { rows: AuditRow[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const selected = rows.find((row) => row.id === selectedId) ?? null;
  const chain = selected?.correlationId ? rows.filter((row) => row.correlationId === selected.correlationId) : [];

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
  const actor = (row: AuditRow) => row.actorName ?? (row.actorId ? `${row.actorId.slice(0, 8)}…` : '—');
  const resource = (row: AuditRow) => `${row.resourceType}${row.resourceId ? `:${row.resourceId.slice(0, 8)}` : ''}`;

  return (
    <>
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <caption className="afx-visually-hidden">Audit events</caption>
          <colgroup>
            <col style={{ width: '12%' }} />
            <col style={{ width: '17%' }} />
            <col style={{ width: '17%' }} />
            <col className={ui.colContact} style={{ width: '13%' }} />
            <col className={ui.colCreated} style={{ width: '12%' }} />
            <col style={{ width: '29%' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Action</th>
              <th scope="col">Resource</th>
              <th scope="col" className={ui.colContact}>
                Actor
              </th>
              <th scope="col" className={ui.colCreated}>
                Correlation
              </th>
              <th scope="col">Before → After · metadata</th>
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
                    aria-label={`Details for ${row.action} at ${row.full}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      setSelectedId(row.id);
                    }}
                  >
                    <span className={styles.cellStack}>
                      <b>{row.day}</b>
                      <span className={ui.sub}>{row.time}</span>
                    </span>
                  </button>
                </td>
                <td>
                  <span className={`${styles.action} ${ui.ellipsis}`}>{row.action}</span>
                </td>
                <td>
                  <span className={`${ui.ellipsis} ${ui.mono} ${ui.sub}`} title={resource(row)}>
                    {resource(row)}
                  </span>
                </td>
                <td className={ui.colContact}>
                  <span className={styles.cellStack}>
                    <b className={ui.ellipsis}>{actor(row)}</b>
                    {row.actorRole ? <span className={ui.sub}>{row.actorRole}</span> : null}
                  </span>
                </td>
                <td className={ui.colCreated}>
                  {row.correlationId && row.correlationHref ? (
                    <Link href={row.correlationHref} className={`${styles.corr} ${ui.ellipsis}`} title="Show every event in this chain" onClick={(event) => event.stopPropagation()}>
                      {row.correlationId}
                    </Link>
                  ) : row.correlationId ? (
                    <span className={`${ui.mono} ${ui.sub} ${ui.ellipsis}`}>{row.correlationId}</span>
                  ) : (
                    <span className={ui.muted}>—</span>
                  )}
                </td>
                <td>
                  <span className={styles.cellStack}>
                    <span className={styles.change} title={row.summary}>
                      {row.summary === '—' ? (
                        <>
                          {row.before ?? '—'} → <b>{row.after ?? '—'}</b>
                        </>
                      ) : (
                        row.summary
                      )}
                    </span>
                  </span>
                  <DeleteRecordButton resource="audit-logs" id={row.id} name={row.action} kind="audit log" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className={ui.cards} aria-label="Audit events">
        {rows.map((row) => (
          <li key={row.id}>
            <button type="button" className={ui.mCard} style={{ width: '100%', font: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer' }} onClick={() => setSelectedId(row.id)} aria-haspopup="dialog">
              <span className={ui.mCardTop}>
                <b className={styles.action}>{row.action}</b>
              </span>
              <span className={`${ui.sub} ${ui.mono}`}>{resource(row)}</span>
              <span className={ui.sub}>
                {actor(row)} · {row.full}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        className={ui.drawer}
        aria-labelledby="audit-drawer-title"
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
                <span className={`${ui.eyebrow} ${ui.mono}`}>{selected.action}</span>
                <h2 id="audit-drawer-title">{resource(selected)}</h2>
                <span className={ui.muted}>{selected.full} IST</span>
              </div>
              <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={close} autoFocus>
                Close
              </button>
            </div>
            <dl className={ui.kv}>
              <dt>Actor</dt>
              <dd>
                <b>{actor(selected)}</b>
                {selected.actorRole ? <span className={ui.sub}> · {selected.actorRole}</span> : null}
                {selected.actorId ? <span className={`${ui.sub} ${ui.mono}`} style={{ display: 'block' }}>{selected.actorId}</span> : null}
              </dd>
              <dt>Resource</dt>
              <dd>
                <span className={ui.mono}>
                  {selected.resourceType}
                  {selected.resourceId ? `:${selected.resourceId}` : ''}
                </span>
                {selected.resourceHref ? (
                  <>
                    {' · '}
                    <Link href={selected.resourceHref} className={ui.cardLink}>
                      Open {selected.resourcePage} →
                    </Link>
                  </>
                ) : null}
              </dd>
              <dt>Correlation</dt>
              <dd className={ui.mono}>{selected.correlationId ?? '—'}</dd>
              <dt>Event ID</dt>
              <dd>
                <span className={ui.mono}>{selected.id}</span> <CopyButton value={selected.id} className={`${ui.btn} ${ui.btnSm}`} ariaLabel="Copy event ID" />
              </dd>
            </dl>
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>WHAT CHANGED</h3>
              {selected.changes.length ? (
                <table className={styles.diff}>
                  <thead>
                    <tr>
                      <th scope="col">Field</th>
                      <th scope="col">From</th>
                      <th scope="col">To</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.changes.map((change) => (
                      <tr key={change.field}>
                        <th scope="row">{auditFieldLabel(change.field)}</th>
                        <td className={ui.mono}>{change.from}</td>
                        <td className={ui.mono}>
                          <b>{change.to}</b>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : selected.before == null && selected.after == null ? (
                <p className={ui.note}>No field change recorded — this action only reads or triggers.</p>
              ) : (
                <table className={styles.diff}>
                  <thead>
                    <tr>
                      <th scope="col">Before</th>
                      <th scope="col">After</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className={ui.mono}>{selected.before ?? '—'}</td>
                      <td className={ui.mono}>
                        <b>{selected.after ?? '—'}</b>
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>METADATA{selected.redacted ? ` · ${selected.redacted} REDACTED` : ''}</h3>
              <pre className={styles.pre}>{selected.metadata}</pre>
              <span className={ui.note}>Sensitive keys are replaced with [REDACTED] before the API responds; long strings are truncated.</span>
            </div>
            {chain.length > 1 ? (
              <div className={styles.section}>
                <h3 className={styles.sectionTitle}>SAME CORRELATION ON THIS PAGE ({chain.length})</h3>
                <div className={styles.chainList}>
                  {chain.map((item) => (
                    <button key={item.id} type="button" className={styles.chainItem} aria-current={item.id === selected.id ? 'true' : undefined} onClick={() => setSelectedId(item.id)}>
                      <span className={`${styles.action} ${ui.ellipsis}`}>{item.action}</span>
                      <span className={ui.sub}>{item.time}</span>
                    </button>
                  ))}
                </div>
                {selected.correlationHref ? (
                  <Link href={selected.correlationHref} className={ui.cardLink}>
                    Show the whole chain →
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </dialog>
    </>
  );
}
