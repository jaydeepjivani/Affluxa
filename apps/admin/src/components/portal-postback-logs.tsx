'use client';

import { Fragment, useState } from 'react';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/portal/postbacks/portal-postbacks.module.css';
import { OUTCOME_TONE } from '@/lib/postbacks/postback-view';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { httpTone, type PortalPostbackLogRow } from '@/lib/affiliate-portal/postbacks-view';

function Detail({ row }: { row: PortalPostbackLogRow }) {
  return (
    <dl className={styles.detail}>
      <dt>Request</dt>
      <dd className={styles.url}>
        <span className={styles.method}>{row.request_method}</span>
        {row.request_url_redacted}
      </dd>
      <dt>What happened</dt>
      <dd>
        <b className={row.outcome === 'failed' ? styles.bad : row.outcome === 'success' ? styles.ok : undefined}>{row.explain}</b>
      </dd>
      <dt>Your server replied</dt>
      <dd className={styles.url}>
        {row.response_status != null ? `HTTP ${row.response_status}` : 'No response'}
        {row.response_body_redacted ? ` · ${row.response_body_redacted}` : ''}
      </dd>
      <dt>Event ID</dt>
      <dd className={ui.mono}>{row.event_id}</dd>
    </dl>
  );
}

function Pill({ row }: { row: PortalPostbackLogRow }) {
  return <span className={`${ui.pill} ${ui[OUTCOME_TONE[row.outcome] ?? 'tone-archived']}`}>{row.outcomeLabel}</span>;
}

/** The affiliate's delivery attempts (already redacted); each row expands to request, reply and explanation. */
export function PortalPostbackLogs({ rows }: { rows: PortalPostbackLogRow[] }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <caption className="afx-visually-hidden">Delivery logs</caption>
          <colgroup>
            <col style={{ width: '112px' }} />
            <col style={{ width: '17%' }} />
            <col style={{ width: '15%' }} />
            <col style={{ width: '72px' }} />
            <col style={{ width: '60px' }} />
            <col style={{ width: '72px' }} />
            <col className={ui.colContact} style={{ width: '28%' }} />
            <col style={{ width: '140px' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Result</th>
              <th scope="col">Event</th>
              <th scope="col">Endpoint</th>
              <th scope="col">Attempt</th>
              <th scope="col">HTTP</th>
              <th scope="col">Time</th>
              <th scope="col" className={ui.colContact}>
                Request (redacted)
              </th>
              <th scope="col">When</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const expanded = open.has(row.id);
              return (
                <Fragment key={row.id}>
                  <tr
                    className={expanded ? ui.rowActive : undefined}
                    onClick={() => {
                      if (!window.getSelection()?.toString()) toggle(row.id);
                    }}
                  >
                    <td>
                      <Pill row={row} />
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`${ui.rowButton} ${styles.expand}`}
                        aria-expanded={expanded}
                        aria-controls={`ppl-${row.id}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggle(row.id);
                        }}
                      >
                        <b className={ui.ellipsis}>{row.eventLabel}</b>
                        <span className={`${ui.sub} ${ui.ellipsis} ${ui.mono}`}>{row.event_type}</span>
                      </button>
                    </td>
                    <td>
                      <span className={ui.ellipsis} title={row.configName}>
                        {row.configName}
                      </span>
                    </td>
                    <td className={ui.mono}>#{row.attempt}</td>
                    <td className={ui.mono}>
                      <b className={styles[httpTone(row.response_status)]}>{row.response_status ?? '—'}</b>
                    </td>
                    <td className={ui.mono}>{row.latency}</td>
                    <td className={ui.colContact}>
                      <span className={`${ui.ellipsis} ${ui.mono} ${ui.sub}`} title={row.request_url_redacted}>
                        {row.request_url_redacted}
                      </span>
                    </td>
                    <td className={ui.sub}>
                      {row.when}
                      <DeleteRecordButton resource="postback-logs" id={row.id} name={row.event_id} kind="postback log" />
                    </td>
                  </tr>
                  {expanded ? (
                    <tr className={styles.detailRow} id={`ppl-${row.id}`}>
                      <td colSpan={8}>
                        <Detail row={row} />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className={ui.cards} aria-label="Delivery logs">
        {rows.map((row) => {
          const expanded = open.has(row.id);
          return (
            <li key={row.id} className={ui.mCard}>
              <button
                type="button"
                className={`${styles.expand} ${styles.cardToggle}`}
                aria-expanded={expanded}
                aria-controls={`ppl-m-${row.id}`}
                onClick={() => toggle(row.id)}
              >
                <span className={ui.mCardTop}>
                  <b className={ui.ellipsis}>{row.eventLabel}</b>
                  <Pill row={row} />
                </span>
                <span className={ui.sub}>
                  {row.configName} · #{row.attempt} · {row.response_status ?? '—'} · {row.latency}
                </span>
                <span className={ui.sub}>{row.when}</span>
              </button>
              {expanded ? (
                <div id={`ppl-m-${row.id}`}>
                  <Detail row={row} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
