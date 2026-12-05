'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { DateTimePicker } from '@affluxa/ui';
import ui from '@/app/clear-ui.module.css';
import {
  ACTIVITY_PAGE_SIZES,
  activityActor,
  activityResource,
  filterActivityEntries,
  paginateActivity,
  sortActivityEntries,
  type ActivityLogEntry,
  type ActivitySortDir,
  type ActivitySortKey,
} from '@/lib/activity/activity-log';
import { auditFieldLabel } from '@affluxa/shared';
import { CopyButton } from '@/components/copy-button';
import styles from './activity-log.module.css';

const COLUMNS: Array<{ key: ActivitySortKey; label: string; className: string }> = [
  { key: 'when', label: 'When', className: styles.colWhen },
  { key: 'action', label: 'Action', className: styles.colAction },
  { key: 'detail', label: 'What changed', className: styles.colDetail },
  { key: 'actor', label: 'Actor', className: styles.colActor },
];

function actionLabel(action: string): string {
  return action
    .split(/[._]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/** Activity rows with search, action, from/to, sorting, page length, and the side drawer. */
export function ActivityLogTable({
  entries,
  timeZone,
  emptyMessage = 'No recorded changes yet.',
  caption = 'Recent activity',
  footnote,
}: {
  entries: ActivityLogEntry[];
  timeZone: string;
  emptyMessage?: string;
  caption?: string;
  footnote?: string;
}) {
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sortKey, setSortKey] = useState<ActivitySortKey>('when');
  const [sortDir, setSortDir] = useState<ActivitySortDir>('desc');
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const drawerTitleId = useId();

  const actions = useMemo(() => [...new Set(entries.map((entry) => entry.action))].sort((a, b) => a.localeCompare(b)), [entries]);
  const filtered = useMemo(() => {
    const matched = filterActivityEntries(entries, { q, action, from, to, timeZone });
    return sortActivityEntries(matched, sortKey, sortDir);
  }, [entries, q, action, from, to, timeZone, sortKey, sortDir]);
  const view = paginateActivity(filtered, page, pageSize);
  const selected = entries.find((entry) => entry.id === selectedId) ?? null;
  const filtering = Boolean(q.trim() || action || from || to);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selected && !dialog.open) dialog.showModal();
    if (!selected && dialog.open) dialog.close();
  }, [selected]);

  function toggleSort(key: ActivitySortKey) {
    setPage(1);
    if (sortKey === key) {
      setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortKey(key);
    setSortDir(key === 'when' ? 'desc' : 'asc');
  }

  function clearFilters() {
    setQ('');
    setAction('');
    setFrom('');
    setTo('');
    setPage(1);
  }

  function open(id: string) {
    if (window.getSelection()?.toString()) return;
    setSelectedId(id);
  }

  const close = () => dialogRef.current?.close();

  const dialog = (
    <dialog
      ref={dialogRef}
      className={`${ui.drawer} ${styles.panel}`}
      aria-labelledby={drawerTitleId}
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
              <h2 id={drawerTitleId}>{actionLabel(selected.action)}</h2>
              <span className={ui.muted}>
                {selected.when} · {timeZone}
              </span>
            </div>
            <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={close} autoFocus>
              Close
            </button>
          </div>
          <dl className={ui.kv}>
            <dt>When</dt>
            <dd>{selected.when}</dd>
            <dt>Action</dt>
            <dd className={ui.mono}>{selected.action}</dd>
            <dt>Actor</dt>
            <dd>
              <b>{activityActor(selected)}</b>
              {selected.actorId ? <span className={`${ui.sub} ${ui.mono}`} style={{ display: 'block' }}>{selected.actorId}</span> : null}
            </dd>
            {activityResource(selected) ? (
              <>
                <dt>Resource</dt>
                <dd className={ui.mono}>{activityResource(selected)}</dd>
              </>
            ) : null}
            {selected.correlationId ? (
              <>
                <dt>Correlation</dt>
                <dd className={ui.mono}>{selected.correlationId}</dd>
              </>
            ) : null}
            <dt>Event ID</dt>
            <dd>
              <span className={ui.mono}>{selected.id}</span>{' '}
              <CopyButton value={selected.id} className={`${ui.btn} ${ui.btnSm}`} ariaLabel="Copy event ID" />
            </dd>
          </dl>
          <div className={ui.noteBox}>
            <span>What happened</span>
            <p>{selected.detail === '—' ? actionLabel(selected.action) : selected.detail}</p>
          </div>
          {selected.changes && selected.changes.length ? (
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>WHAT CHANGED</h3>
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
            </div>
          ) : selected.before || selected.after ? (
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>BEFORE → AFTER</h3>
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
            </div>
          ) : null}
          {selected.metadata && selected.metadata !== '{}' ? (
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>METADATA</h3>
              <pre className={styles.pre}>{selected.metadata}</pre>
            </div>
          ) : null}
          {footnote ? <p className={ui.note}>{footnote}</p> : null}
        </div>
      ) : null}
    </dialog>
  );

  if (!entries.length) {
    return <p className={ui.note}>{emptyMessage}</p>;
  }

  const fromRow = view.total === 0 ? 0 : (view.page - 1) * view.pageSize + 1;
  const toRow = Math.min(view.page * view.pageSize, view.total);

  return (
    <>
      <div className={styles.filters} role="search" aria-label={`${caption} filters`}>
        <label className={styles.box}>
          <span>Search</span>
          <input
            type="search"
            name="activity_q"
            value={q}
            placeholder="Action, detail, actor"
            aria-label="Search activity"
            onChange={(event) => {
              setQ(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <label className={styles.box}>
          <span>Action</span>
          <select
            name="activity_action"
            value={action}
            aria-label="Filter by action"
            onChange={(event) => {
              setAction(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            {actions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.box}>
          <span>From</span>
          <DateTimePicker
            bare
            label="From"
            name="activity_from"
            value={from}
            onChange={(value) => {
              setFrom(value);
              setPage(1);
            }}
          />
        </label>
        <label className={styles.box}>
          <span>To</span>
          <DateTimePicker
            bare
            label="To"
            name="activity_to"
            value={to}
            onChange={(value) => {
              setTo(value);
              setPage(1);
            }}
          />
        </label>
        <label>
          <span className="afx-visually-hidden">Rows per page</span>
          <select
            name="activity_page_size"
            className={ui.pageSize}
            value={String(view.pageSize)}
            aria-label="Rows per page"
            onChange={(event) => {
              setPageSize(Number(event.target.value));
              setPage(1);
            }}
          >
            {ACTIVITY_PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size} / page
              </option>
            ))}
          </select>
        </label>
        {filtering ? (
          <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={clearFilters}>
            Clear
          </button>
        ) : null}
      </div>

      {view.total === 0 ? (
        <div className={ui.emptySm}>
          <b>No activity matches these filters</b>
          <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={clearFilters}>
            Clear filters
          </button>
        </div>
      ) : (
        <>
          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${styles.table}`}>
              <caption className="afx-visually-hidden">{caption}</caption>
              <colgroup>
                <col className={styles.colWhen} />
                <col className={styles.colAction} />
                <col className={styles.colDetail} />
                <col className={styles.colActor} />
              </colgroup>
              <thead>
                <tr>
                  {COLUMNS.map((column) => {
                    const active = sortKey === column.key;
                    return (
                      <th key={column.key} scope="col" className={column.className} aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <button type="button" className={styles.sortBtn} onClick={() => toggleSort(column.key)}>
                          {column.label}
                          <span className={styles.sortMark} aria-hidden="true">
                            {active ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}
                          </span>
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {view.items.map((entry) => (
                  <tr key={entry.id} className={entry.id === selectedId ? ui.rowActive : undefined} onClick={() => open(entry.id)}>
                    <td>
                      <button
                        type="button"
                        className={ui.rowButton}
                        aria-haspopup="dialog"
                        aria-label={`Details for ${entry.action} at ${entry.when}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedId(entry.id);
                        }}
                      >
                        <b>{entry.when}</b>
                      </button>
                    </td>
                    <td className={styles.colAction}>
                      <span className={styles.cellText} title={actionLabel(entry.action)}>
                        {actionLabel(entry.action)}
                      </span>
                    </td>
                    <td className={styles.colDetail}>
                      <span className={styles.cellText} title={entry.detail}>
                        {entry.detail}
                      </span>
                    </td>
                    <td className={styles.colActor}>
                      <span className={styles.cellText}>{activityActor(entry)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className={ui.cards} aria-label={caption}>
            {view.items.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  className={ui.mCard}
                  style={{ width: '100%', font: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer' }}
                  onClick={() => setSelectedId(entry.id)}
                  aria-haspopup="dialog"
                >
                  <span className={ui.mCardTop}>
                    <b>{actionLabel(entry.action)}</b>
                  </span>
                  <span className={ui.sub}>{entry.detail}</span>
                  <span className={ui.sub}>
                    {activityActor(entry)} · {entry.when}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <div className={`${ui.pagination} ${styles.pager}`}>
            <span className="afx-pagination-meta">
              Showing {fromRow}–{toRow} of {view.total} · page {view.page}/{view.totalPages}
            </span>
            <div className="afx-pagination-links">
              <button type="button" className="afx-pagination-link" disabled={view.page <= 1} onClick={() => setPage(view.page - 1)}>
                Previous
              </button>
              <button type="button" className="afx-pagination-link" disabled={view.page >= view.totalPages} onClick={() => setPage(view.page + 1)}>
                Next
              </button>
            </div>
          </div>
        </>
      )}
      {dialog}
    </>
  );
}
