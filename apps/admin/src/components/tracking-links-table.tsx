'use client';

import { Fragment, useState } from 'react';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/tracking-links/tracking-links.module.css';
import { CopyButton } from '@/components/copy-button';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { LOCKED_PARAMS, hostAndPath } from '@/lib/tracking/tracking-link-view';

export type TrackingLinkRow = {
  id: string;
  click_id: string;
  affiliateName: string;
  campaignName: string;
  generated_url: string;
  base_url: string;
  params: Record<string, string>;
  tags: string[];
  created: string;
};

const isWebUrl = (url: string) => /^https?:\/\//i.test(url);

function Detail({ row }: { row: TrackingLinkRow }) {
  return (
    <>
      <p className={styles.url}>{row.generated_url}</p>
      <dl className={styles.detail}>
        {Object.entries(row.params).map(([key, value]) => (
          <Fragment key={key}>
            <dt>
              {key}
              {(LOCKED_PARAMS as readonly string[]).includes(key) ? <span className={styles.lock}>LOCKED</span> : null}
            </dt>
            <dd className={ui.mono}>{value}</dd>
          </Fragment>
        ))}
        <dt>base_url</dt>
        <dd className={ui.mono}>{row.base_url}</dd>
      </dl>
    </>
  );
}

/** Generated links; each row expands to show the full URL and every parameter. */
export function TrackingLinksTable({ rows }: { rows: TrackingLinkRow[] }) {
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
          <caption className="afx-visually-hidden">Generated tracking links</caption>
          <colgroup>
            <col style={{ width: '20%' }} />
            <col className={ui.colContact} style={{ width: '15%' }} />
            <col className={ui.colCreated} style={{ width: '15%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '112px' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Click ID</th>
              <th scope="col" className={ui.colContact}>
                Affiliate
              </th>
              <th scope="col" className={ui.colCreated}>
                Campaign
              </th>
              <th scope="col">Subs · source</th>
              <th scope="col">URL</th>
              <th scope="col">Created</th>
              <th scope="col">
                <span className="afx-visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const expanded = open.has(row.id);
              const { host, path } = hostAndPath(row.generated_url);
              return (
                <Fragment key={row.id}>
                  <tr
                    className={expanded ? ui.rowActive : undefined}
                    onClick={() => {
                      if (!window.getSelection()?.toString()) toggle(row.id);
                    }}
                  >
                    <td>
                      <button
                        type="button"
                        className={`${ui.rowButton} ${styles.expand}`}
                        aria-expanded={expanded}
                        aria-controls={`tl-${row.id}`}
                        aria-label={`${expanded ? 'Hide' : 'Show'} parameters for ${row.click_id}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggle(row.id);
                        }}
                      >
                        <b className={`${ui.mono} ${ui.ellipsis}`}>{row.click_id}</b>
                      </button>
                    </td>
                    <td className={ui.colContact}>
                      <span className={ui.ellipsis}>{row.affiliateName}</span>
                    </td>
                    <td className={ui.colCreated}>
                      <span className={ui.ellipsis}>{row.campaignName}</span>
                    </td>
                    <td>
                      {row.tags.length ? (
                        <span className={styles.tags}>
                          {row.tags.map((tag) => (
                            <span key={tag} className={ui.chip}>
                              {tag.length > 18 ? `${tag.slice(0, 18)}…` : tag}
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span className={ui.muted}>—</span>
                      )}
                    </td>
                    <td>
                      <span className={styles.cellStack} title={row.generated_url}>
                        <span className={ui.ellipsis}>{host}</span>
                        <span className={`${ui.sub} ${ui.mono} ${ui.ellipsis}`}>{path || '/'}</span>
                      </span>
                    </td>
                    <td className={ui.sub}>{row.created}</td>
                    <td>
                      <span className={styles.rowActions}>
                        <DeleteRecordButton resource="tracking-links" id={row.id} name={row.click_id} kind="tracking link" />
                        <CopyButton value={row.generated_url} className={styles.copy} ariaLabel={`Copy link ${row.click_id}`} />
                        {isWebUrl(row.generated_url) ? (
                          <a
                            className={styles.iconLink}
                            href={row.generated_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open link ${row.click_id}`}
                            onClick={(event) => event.stopPropagation()}
                          >
                            ↗
                          </a>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                  {expanded ? (
                    <tr className={styles.detailRow} id={`tl-${row.id}`}>
                      <td colSpan={7}>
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

      <ul className={ui.cards} aria-label="Generated tracking links">
        {rows.map((row) => {
          const expanded = open.has(row.id);
          const { host, path } = hostAndPath(row.generated_url);
          return (
            <li key={row.id} className={ui.mCard}>
              <span className={ui.mCardTop}>
                <b className={`${ui.mono} ${ui.ellipsis}`}>{row.click_id}</b>
                <CopyButton value={row.generated_url} className={styles.copy} ariaLabel={`Copy link ${row.click_id}`} />
              </span>
              <button
                type="button"
                className={`${styles.expand} ${styles.cellStack}`}
                aria-expanded={expanded}
                aria-controls={`tl-m-${row.id}`}
                onClick={() => toggle(row.id)}
              >
                <span className={ui.sub}>
                  {row.affiliateName} · {row.campaignName}
                </span>
                <span className={`${ui.sub} ${ui.mono} ${ui.ellipsis}`}>
                  {host}
                  {path}
                </span>
                <span className={ui.sub}>{row.created}</span>
              </button>
              {expanded ? (
                <div id={`tl-m-${row.id}`}>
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
