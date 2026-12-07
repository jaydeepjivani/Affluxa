'use client';

import Link from 'next/link';
import { Fragment, useState } from 'react';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/postbacks/postbacks.module.css';
import { CopyIcon } from '@/app/leads/lead-identity';
import { OUTCOME_TONE, latencyLabel } from '@/lib/postbacks/postback-view';
import { DeleteRecordButton } from '@/components/delete-record-button';

export type PostbackLogRow = {
  id: string;
  postback_config_id: string;
  configName: string;
  event_id: string;
  event_type: string;
  lead_status: string | null;
  /** Affluxa lead id resolved from the CRM external id. */
  lead_id: string | null;
  external_lead_id: string | null;
  attempt: number;
  idempotency_key: string;
  request_method: string;
  request_url_redacted: string;
  response_status: number | null;
  response_body_redacted: string | null;
  latency_ms: number | null;
  outcome: string;
  error_message: string | null;
  created: string;
};

function rerunHref(row: PostbackLogRow) {
  const query = new URLSearchParams({ config: row.postback_config_id, event_type: row.event_type });
  if (row.external_lead_id) query.set('external_lead_id', row.external_lead_id);
  return `/postbacks/dispatch?${query.toString()}`;
}

function eventMeta(row: PostbackLogRow): string {
  return [row.event_type, row.lead_status, row.configName].filter(Boolean).join(' · ');
}

function EventIds({ row }: { row: PostbackLogRow }) {
  return (
    <span className={styles.eventStack}>
      <span className={styles.idLine}>
        <span className={styles.fullId}>{row.event_id}</span>
        <CopyIcon value={row.event_id} label="Copy event id" />
      </span>
      {row.lead_id ? (
        <span className={styles.idLine}>
          <Link href={`/leads/${row.lead_id}`} className={styles.fullId} onClick={(event) => event.stopPropagation()}>
            {row.lead_id}
          </Link>
          <CopyIcon value={row.lead_id} label="Copy Affluxa lead id" />
        </span>
      ) : (
        <span className={ui.muted}>No Affluxa lead</span>
      )}
    </span>
  );
}

function Detail({ row }: { row: PostbackLogRow }) {
  return (
    <>
      <dl className={styles.detail}>
        <dt>Request</dt>
        <dd className={styles.url}>
          <span className={styles.method}>{row.request_method}</span>
          {row.request_url_redacted}
        </dd>
        {row.error_message ? (
          <>
            <dt>Error</dt>
            <dd style={{ color: 'var(--p-bad)' }}>{row.error_message}</dd>
          </>
        ) : null}
        <dt>Response</dt>
        <dd className={styles.url}>
          {row.response_status != null ? `HTTP ${row.response_status}` : 'No response'}
          {row.response_body_redacted ? ` · ${row.response_body_redacted}` : ''}
        </dd>
        <dt>Postback</dt>
        <dd>{row.configName}</dd>
        <dt>Idempotency key</dt>
        <dd className={ui.mono}>{row.idempotency_key}</dd>
        <dt>Lead</dt>
        <dd>
          {row.external_lead_id ? (
            <Link className={ui.cardLink} href={`/leads?external_lead_id=${encodeURIComponent(row.external_lead_id)}`}>
              {row.external_lead_id}
            </Link>
          ) : (
            <span className={ui.muted}>—</span>
          )}
        </dd>
      </dl>
      <div className={styles.detailActions}>
        <Link className={`${ui.btn} ${ui.btnSm}`} href={rerunHref(row)}>
          Re-run in manual dispatch
        </Link>
      </div>
    </>
  );
}

/** Dispatch attempts; each row expands to show the redacted request, response and error. */
export function PostbackLogsTable({ rows }: { rows: PostbackLogRow[] }) {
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
          <caption className="afx-visually-hidden">Postback logs</caption>
          <colgroup>
            <col style={{ width: '104px' }} />
            <col />
            <col style={{ width: '72px' }} />
            <col style={{ width: '72px' }} />
            <col style={{ width: '84px' }} />
            <col style={{ width: '160px' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Outcome</th>
              <th scope="col">Event</th>
              <th scope="col">Attempt</th>
              <th scope="col">Status</th>
              <th scope="col">Latency</th>
              <th scope="col">Created</th>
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
                      <span className={`${ui.pill} ${ui[OUTCOME_TONE[row.outcome] ?? 'tone-archived']}`}>{row.outcome}</span>
                    </td>
                    <td>
                      <div className={styles.eventStack}>
                        <EventIds row={row} />
                        <button
                          type="button"
                          className={`${ui.rowButton} ${styles.expand}`}
                          aria-expanded={expanded}
                          aria-controls={`log-${row.id}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            toggle(row.id);
                          }}
                        >
                          <span className={ui.sub}>{eventMeta(row)}</span>
                        </button>
                      </div>
                    </td>
                    <td>{row.attempt}</td>
                    <td className={ui.mono}>{row.response_status ?? '—'}</td>
                    <td>{latencyLabel(row.latency_ms)}</td>
                    <td className={ui.sub}>
                      {row.created}
                      <DeleteRecordButton resource="postback-logs" id={row.id} name={row.event_id} kind="postback log" />
                    </td>
                  </tr>
                  {expanded ? (
                    <tr className={styles.detailRow} id={`log-${row.id}`}>
                      <td colSpan={6}>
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

      <ul className={ui.cards} aria-label="Postback logs">
        {rows.map((row) => {
          const expanded = open.has(row.id);
          return (
            <li key={row.id} className={ui.mCard}>
              <span className={ui.mCardTop}>
                <EventIds row={row} />
                <span className={`${ui.pill} ${ui[OUTCOME_TONE[row.outcome] ?? 'tone-archived']}`}>{row.outcome}</span>
              </span>
              <button
                type="button"
                className={styles.expand}
                style={{ display: 'flex', flexDirection: 'column', gap: 4, width: '100%' }}
                aria-expanded={expanded}
                aria-controls={`log-m-${row.id}`}
                onClick={() => toggle(row.id)}
              >
                <span className={ui.sub}>
                  {eventMeta(row)} · attempt {row.attempt} · {row.response_status ?? '—'} · {latencyLabel(row.latency_ms)}
                </span>
                <span className={ui.sub}>{row.created}</span>
              </button>
              {expanded ? (
                <div id={`log-m-${row.id}`}>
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
