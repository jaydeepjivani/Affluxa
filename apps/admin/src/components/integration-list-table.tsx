'use client';

import Link from 'next/link';
import ui from '@/app/clear-ui.module.css';
import { DeleteRecordButton } from '@/components/delete-record-button';
import styles from '@/app/integrations/integrations.module.css';
import { INTEGRATION_STATUS_TONE, cap } from '@/lib/integration/integration-view';

export type IntegrationListRow = {
  id: string;
  name: string;
  description: string;
  slug: string;
  status: string;
  rate: number;
  /** Active keys, or null when keys couldn't be loaded. */
  activeKeys: number | null;
  /** Requests among the recent logs, or null when logs couldn't be loaded. */
  requests: number | null;
  failed: number;
  last: string | null;
};

/** Integrations table (cards on phones); a row opens the integration. */
export function IntegrationListTable({ rows }: { rows: IntegrationListRow[] }) {
  const pill = (status: string) => <span className={`${ui.pill} ${ui[INTEGRATION_STATUS_TONE[status] ?? 'tone-archived']}`}>{cap(status)}</span>;

  return (
    <>
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <caption className="afx-visually-hidden">Integrations</caption>
          <colgroup>
            <col style={{ width: '28%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '110px' }} />
            <col style={{ width: '96px' }} />
            <col className={ui.colContact} style={{ width: '72px' }} />
            <col className={ui.colCreated} style={{ width: '14%' }} />
            <col style={{ width: '16%' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Slug</th>
              <th scope="col">Status</th>
              <th scope="col" className={ui.num}>
                Rate / min
              </th>
              <th scope="col" className={`${ui.colContact} ${ui.num}`}>
                Keys
              </th>
              <th scope="col" className={ui.colCreated}>
                Recent · errors
              </th>
              <th scope="col">Last request</th>
              <th scope="col">
                <span className="afx-visually-hidden">Delete</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                onClick={(event) => {
                  // Whole row opens the integration via its name link (keeps client-side navigation).
                  if (!window.getSelection()?.toString()) event.currentTarget.querySelector<HTMLAnchorElement>('a[href]')?.click();
                }}
              >
                <td>
                  <div className={styles.cellStack}>
                    <Link href={`/integrations/${row.id}`} className={ui.rowButton} onClick={(event) => event.stopPropagation()}>
                      <b className={ui.ellipsis}>{row.name}</b>
                    </Link>
                    {row.description ? <span className={`${ui.sub} ${ui.ellipsis}`}>{row.description}</span> : null}
                  </div>
                </td>
                <td>
                  <span className={`${ui.mono} ${ui.ellipsis} ${ui.sub}`}>{row.slug}</span>
                </td>
                <td>{pill(row.status)}</td>
                <td className={ui.num}>{row.rate}</td>
                <td className={`${ui.colContact} ${ui.num}`}>{row.activeKeys ?? '—'}</td>
                <td className={ui.colCreated}>
                  {row.requests == null ? (
                    <span className={ui.muted}>—</span>
                  ) : (
                    <span>
                      <b>{row.requests}</b>
                      {row.failed ? <span className={ui.sub} style={{ color: 'var(--p-bad)' }}> · {row.failed} failed</span> : null}
                    </span>
                  )}
                </td>
                <td className={ui.sub}>{row.last ?? '—'}</td>
                <td>
                  <DeleteRecordButton resource="integrations" id={row.id} name={row.name} kind="integration" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className={ui.cards} aria-label="Integrations">
        {rows.map((row) => (
          <li key={row.id}>
            <Link href={`/integrations/${row.id}`} className={ui.mCard}>
              <span className={ui.mCardTop}>
                <b className={ui.ellipsis}>{row.name}</b>
                {pill(row.status)}
              </span>
              <span className={`${ui.sub} ${ui.mono} ${ui.ellipsis}`}>{row.slug}</span>
              <span className={ui.sub}>
                {row.rate} / min · {row.activeKeys ?? '—'} active keys
                {row.requests != null ? ` · ${row.requests} recent${row.failed ? `, ${row.failed} failed` : ''}` : ''}
              </span>
              {row.last ? <span className={ui.sub}>Last request {row.last}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
