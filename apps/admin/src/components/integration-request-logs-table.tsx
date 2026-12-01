'use client';

import Link from 'next/link';
import { Fragment, useState } from 'react';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/integrations/integrations.module.css';
import { REQUEST_OUTCOME_TONE, durationLabel, statusCodeTone } from '@/lib/integration/integration-view';
import { DeleteRecordButton } from '@/components/delete-record-button';

export type RequestLogRow = {
  id: string;
  integration_id: string;
  /** Integration name (null hides the integration column, e.g. on an integration's own page). */
  integrationName: string | null;
  request_id: string;
  method: string;
  path: string;
  status_code: number;
  outcome: string;
  error_code: string | null;
  duration_ms: number;
  /** received_at formatted on the server. */
  received: string;
};

function Detail({ row }: { row: RequestLogRow }) {
  return (
    <dl className={styles.detail}>
      <dt>Received</dt>
      <dd>{row.received}</dd>
      <dt>Request ID</dt>
      <dd className={ui.mono}>{row.request_id}</dd>
      <dt>Request</dt>
      <dd className={ui.mono}>
        <span className={styles.method}>{row.method}</span> {row.path}
      </dd>
      <dt>Response</dt>
      <dd>
        HTTP {row.status_code} · {row.outcome} · {durationLabel(row.duration_ms)}
      </dd>
      <dt>Error code</dt>
      <dd className={ui.mono}>{row.error_code ?? '—'}</dd>
      <dt>Integration</dt>
      <dd>
        <Link className={ui.cardLink} href={`/integrations/${row.integration_id}`}>
          {row.integrationName ?? 'Open integration'} →
        </Link>
      </dd>
    </dl>
  );
}

/** Inbound CI4 calls; each row expands to the stored (redacted) summary. */
export function IntegrationRequestLogsTable({ rows, caption = 'Integration request logs' }: { rows: RequestLogRow[]; caption?: string }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const showIntegration = rows.some((row) => row.integrationName != null);
  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const pill = (outcome: string) => <span className={`${ui.pill} ${ui[REQUEST_OUTCOME_TONE[outcome] ?? 'tone-archived']}`}>{outcome}</span>;
  const cols = showIntegration ? 8 : 7;

  return (
    <>
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <caption className="afx-visually-hidden">{caption}</caption>
          <colgroup>
            <col style={{ width: '16%' }} />
            <col style={{ width: '20%' }} />
            {showIntegration ? <col className={ui.colContact} style={{ width: '14%' }} /> : null}
            <col style={{ width: '76px' }} />
            <col style={{ width: '24%' }} />
            <col style={{ width: '68px' }} />
            <col style={{ width: '104px' }} />
            <col className={ui.colCreated} style={{ width: '76px' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Received</th>
              <th scope="col">Request ID</th>
              {showIntegration ? (
                <th scope="col" className={ui.colContact}>
                  Integration
                </th>
              ) : null}
              <th scope="col">Method</th>
              <th scope="col">Path</th>
              <th scope="col">Status</th>
              <th scope="col">Outcome</th>
              <th scope="col" className={`${ui.colCreated} ${ui.num}`}>
                Time
              </th>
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
                    <td className={ui.sub}>{row.received}</td>
                    <td>
                      <button
                        type="button"
                        className={`${ui.rowButton} ${styles.expand}`}
                        aria-expanded={expanded}
                        aria-controls={`rlog-${row.id}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggle(row.id);
                        }}
                      >
                        <span className={`${ui.mono} ${ui.ellipsis}`}>{row.request_id}</span>
                      </button>
                    </td>
                    {showIntegration ? (
                      <td className={ui.colContact}>
                        <span className={ui.ellipsis}>{row.integrationName}</span>
                      </td>
                    ) : null}
                    <td>
                      <span className={styles.method}>{row.method}</span>
                    </td>
                    <td>
                      <span className={`${ui.mono} ${ui.ellipsis} ${ui.sub}`} title={row.path}>
                        {row.path}
                      </span>
                    </td>
                    <td>
                      <span className={`${styles.code} ${ui[statusCodeTone(row.status_code)]}`}>{row.status_code}</span>
                    </td>
                    <td>{pill(row.outcome)}</td>
                    <td className={`${ui.colCreated} ${ui.num} ${ui.sub}`}>
                      {durationLabel(row.duration_ms)}
                      <DeleteRecordButton resource="integration-request-logs" id={row.id} name={row.request_id} kind="request log" />
                    </td>
                  </tr>
                  {expanded ? (
                    <tr className={styles.detailRow} id={`rlog-${row.id}`}>
                      <td colSpan={cols}>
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

      <ul className={ui.cards} aria-label={caption}>
        {rows.map((row) => {
          const expanded = open.has(row.id);
          return (
            <li key={row.id} className={ui.mCard}>
              <button
                type="button"
                className={styles.expand}
                style={{ display: 'flex', flexDirection: 'column', gap: 4, width: '100%' }}
                aria-expanded={expanded}
                aria-controls={`rlog-m-${row.id}`}
                onClick={() => toggle(row.id)}
              >
                <span className={ui.mCardTop}>
                  <b className={`${ui.mono} ${ui.ellipsis}`}>{row.request_id}</b>
                  {pill(row.outcome)}
                </span>
                <span className={`${ui.sub} ${ui.mono}`} style={{ overflowWrap: 'anywhere' }}>
                  {row.method} {row.path}
                </span>
                <span className={ui.sub}>
                  HTTP {row.status_code}
                  {row.error_code ? ` · ${row.error_code}` : ''} · {durationLabel(row.duration_ms)} · {row.received}
                </span>
              </button>
              {expanded ? (
                <div id={`rlog-m-${row.id}`}>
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
