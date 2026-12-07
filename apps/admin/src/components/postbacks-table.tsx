'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { PostbackConfig } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import { DeleteRecordButton } from '@/components/delete-record-button';
import styles from '@/app/postbacks/postbacks.module.css';
import { OUTCOME_TONE, POSTBACK_STATUS_TONE, hostOf, templateParts } from '@/lib/postbacks/postback-view';

export type PostbackRow = PostbackConfig & {
  affiliateName: string;
  campaignName: string;
  last: { outcome: string; when: string } | null;
  deliveries: Array<{ id: string; outcome: string; summary: string; when: string }>;
  rate: string;
};

/** Postback configurations (cards on phones) with a details drawer. */
export function PostbacksTable({ rows }: { rows: PostbackRow[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const selected = rows.find((row) => row.id === selectedId) ?? null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selectedId && selected && !dialog.open) dialog.showModal();
    if (selectedId && !selected && dialog.open) dialog.close();
  }, [selectedId, selected]);

  const open = (id: string) => {
    if (window.getSelection()?.toString()) return;
    setSelectedId(id);
  };
  const close = () => dialogRef.current?.close();

  return (
    <>
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <caption className="afx-visually-hidden">Postback configs</caption>
          <colgroup>
            <col style={{ width: '20%' }} />
            <col className={ui.colContact} style={{ width: '14%' }} />
            <col className={ui.colCreated} style={{ width: '13%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '72px' }} />
            <col style={{ width: '64px' }} />
            <col style={{ width: '96px' }} />
            <col style={{ width: '15%' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col" className={ui.colContact}>
                Affiliate
              </th>
              <th scope="col" className={ui.colCreated}>
                Campaign
              </th>
              <th scope="col">Events</th>
              <th scope="col">Method</th>
              <th scope="col">Secret</th>
              <th scope="col">Status</th>
              <th scope="col">Last delivery</th>
              <th scope="col">
                <span className="afx-visually-hidden">Delete</span>
              </th>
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
                    aria-label={`Details for ${row.name}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      setSelectedId(row.id);
                    }}
                  >
                    <b className={ui.ellipsis}>{row.name}</b>
                    <span className={`${ui.sub} ${ui.mono} ${ui.ellipsis}`}>{hostOf(row.url_template)}</span>
                  </button>
                </td>
                <td className={ui.colContact}>
                  <span className={ui.ellipsis}>{row.affiliateName}</span>
                </td>
                <td className={ui.colCreated}>
                  <span className={`${ui.ellipsis} ${row.campaign_id ? '' : ui.muted}`}>{row.campaignName}</span>
                </td>
                <td>
                  <span className={styles.events}>
                    {row.fire_on.map((event) => (
                      <span key={event} className={ui.chip}>
                        {event.replace('lead.', '')}
                      </span>
                    ))}
                    {(row.fire_on_status ?? []).map((status) => (
                      <span key={status} className={`${ui.chip} ${ui.chipAcc}`}>
                        {status}
                      </span>
                    ))}
                  </span>
                </td>
                <td className={ui.mono}>{row.http_method}</td>
                <td>{row.has_secret ? 'yes' : 'no'}</td>
                <td>
                  <span className={`${ui.pill} ${ui[POSTBACK_STATUS_TONE[row.status] ?? 'tone-archived']}`}>{row.status}</span>
                </td>
                <td>
                  {row.last ? (
                    <span className={styles.cellStack}>
                      <b className={ui[OUTCOME_TONE[row.last.outcome] ?? 'tone-archived']} style={{ color: 'var(--tone)' }}>
                        {row.last.outcome}
                      </b>
                      <span className={ui.sub}>{row.last.when}</span>
                    </span>
                  ) : (
                    <span className={ui.muted}>No deliveries</span>
                  )}
                </td>
                <td>
                  <DeleteRecordButton resource="postbacks" id={row.id} name={row.name} kind="postback" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className={ui.cards} aria-label="Postback configs">
        {rows.map((row) => (
          <li key={row.id}>
            <button type="button" className={`${ui.mCard} ${styles.cardButton}`} onClick={() => setSelectedId(row.id)} aria-haspopup="dialog">
              <span className={ui.mCardTop}>
                <b>{row.name}</b>
                <span className={`${ui.pill} ${ui[POSTBACK_STATUS_TONE[row.status] ?? 'tone-archived']}`}>{row.status}</span>
              </span>
              <span className={ui.sub}>
                {row.affiliateName} · {row.fire_on.join(', ')}
                {(row.fire_on_status ?? []).length ? ` · ${row.fire_on_status.join(', ')}` : ''}
              </span>
              <span className={ui.sub}>{row.last ? `Last: ${row.last.outcome} · ${row.last.when}` : 'No deliveries yet'}</span>
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        className={ui.drawer}
        aria-labelledby="pb-drawer-title"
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
                  Postback · <span className={ui.mono}>{selected.id.slice(0, 8)}</span>
                </span>
                <h2 id="pb-drawer-title">{selected.name}</h2>
                <span className={ui.muted}>
                  {selected.affiliateName} · {selected.campaignName}
                </span>
              </div>
              <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={close} autoFocus>
                Close
              </button>
            </div>
            <div className={ui.titleRow}>
              <span className={`${ui.pill} ${ui[POSTBACK_STATUS_TONE[selected.status] ?? 'tone-archived']}`}>{selected.status}</span>
              <span className={ui.sub}>{selected.status === 'active' ? 'Fires on matching lead events' : 'Disabled — events are logged as skipped'}</span>
            </div>
            <div>
              <span className={ui.eyebrow}>URL template · {selected.http_method}</span>
              <p className={styles.template}>
                {templateParts(selected.url_template).map((part, index) => (
                  <span key={index} className={part.macro ? styles.macro : undefined}>
                    {part.text}
                  </span>
                ))}
              </p>
            </div>
            <dl className={ui.kv}>
              <dt>Fires on</dt>
              <dd>
                <span className={styles.events}>
                  {selected.fire_on.map((event) => (
                    <span key={event} className={ui.chip}>
                      {event}
                    </span>
                  ))}
                </span>
              </dd>
              <dt>Lead status</dt>
              <dd>
                <span className={styles.events}>
                  {(selected.fire_on_status ?? []).length ? (
                    selected.fire_on_status.map((status) => (
                      <span key={status} className={ui.chip}>
                        {status}
                      </span>
                    ))
                  ) : (
                    <span className={ui.muted}>Any</span>
                  )}
                </span>
              </dd>
              <dt>Secret header</dt>
              <dd className={ui.mono}>{selected.secret_header_name ? `${selected.secret_header_name}: ••••••` : selected.has_secret ? 'Secret set' : 'None'}</dd>
              <dt>Success rate</dt>
              <dd>
                <b>{selected.rate}</b>
              </dd>
            </dl>
            <div>
              <span className={ui.eyebrow}>Recent deliveries</span>
              {selected.deliveries.length ? (
                <ul className={styles.recent}>
                  {selected.deliveries.map((delivery) => (
                    <li key={delivery.id} className={styles.recentRow}>
                      <span className={`${ui.pill} ${ui[OUTCOME_TONE[delivery.outcome] ?? 'tone-archived']}`}>{delivery.outcome}</span>
                      <span className={`${ui.sub} ${ui.ellipsis}`}>{delivery.summary}</span>
                      <span className={ui.sub}>{delivery.when}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={ui.note}>No deliveries yet.</p>
              )}
            </div>
            <div className={ui.drawerActions}>
              <Link className={ui.btnInk} href={`/postbacks/dispatch?config=${selected.id}`}>
                Manual dispatch
              </Link>
              <Link className={ui.btn} href={`/postbacks/logs?config=${selected.id}`}>
                Dispatch logs
              </Link>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
