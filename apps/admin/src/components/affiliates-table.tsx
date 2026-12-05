'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { AffiliateAdminRecord } from '@affluxa/shared';
import styles from '@/app/clear-ui.module.css';
import { DeleteRecordButton } from '@/components/delete-record-button';

export type AffiliateRow = AffiliateAdminRecord & { createdLabel: string };

const STATUS_LABEL: Record<string, string> = {
  active: 'Active',
  suspended: 'Suspended',
  inactive: 'Inactive',
};

export function StatusPill({ status, large }: { status: string; large?: boolean }) {
  return (
    <span className={[styles.pill, large ? styles.pillLg : '', styles[`tone-${status}`] ?? styles['tone-inactive']].join(' ')}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

function usersSummary(row: AffiliateAdminRecord) {
  const users = row.users ?? [];
  return { total: users.length, active: users.filter((user) => user.is_active).length };
}

/** Affiliate companies table (cards on phones) with a quick-view drawer. */
export function AffiliatesTable({ rows, managerSortHref }: { rows: AffiliateRow[]; managerSortHref?: string }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const selected = rows.find((row) => row.id === selectedId) ?? null;

  // Native modal dialog: traps focus, closes on Escape, restores focus to the opener.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (selectedId && dialog && !dialog.open) dialog.showModal();
  }, [selectedId]);

  const close = () => dialogRef.current?.close();

  return (
    <>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <caption className="afx-visually-hidden">Affiliate companies</caption>
          <colgroup>
            <col style={{ width: '18%' }} />
            <col style={{ width: '16%' }} />
            <col className={styles.colContact} style={{ width: '12%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '108px' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '100px' }} />
            <col className={styles.colCreated} style={{ width: '100px' }} />
            <col style={{ width: '72px' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col" className={styles.colContact}>
                Primary contact
              </th>
              <th scope="col">
                {managerSortHref ? <Link href={managerSortHref}>Manager</Link> : 'Manager'}
              </th>
              <th scope="col">Status</th>
              <th scope="col">External ID</th>
              <th scope="col" className={styles.num}>
                Users
              </th>
              <th scope="col" className={styles.colCreated}>
                Created
              </th>
              <th scope="col">
                <span className="afx-visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const users = usersSummary(row);
              return (
                <tr
                  key={row.id}
                  className={row.id === selectedId ? styles.rowActive : undefined}
                  onClick={() => {
                    // Selecting text (e.g. copying an email) shouldn't open the drawer.
                    if (window.getSelection()?.toString()) return;
                    setSelectedId(row.id);
                  }}
                >
                  <td className={styles.nameCell}>
                    <button
                      type="button"
                      className={styles.rowButton}
                      aria-haspopup="dialog"
                      aria-label={`Quick view ${row.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedId(row.id);
                      }}
                    >
                      <b className={styles.ellipsis}>{row.name}</b>
                      <span className={`${styles.sub} ${styles.ellipsis}`}>{row.legal_name || '—'}</span>
                    </button>
                  </td>
                  <td>
                    <span className={`${styles.ellipsis} ${row.company_email ? '' : styles.muted}`}>{row.company_email ?? '—'}</span>
                  </td>
                  <td className={styles.colContact}>
                    <span className={styles.ellipsis}>{row.primary_contact_name || '—'}</span>
                  </td>
                  <td>
                    <span className={styles.ellipsis}>{row.manager_dba || '—'}</span>
                  </td>
                  <td>
                    <StatusPill status={row.status} />
                  </td>
                  <td>
                    <span className={`${styles.ellipsis} ${styles.mono} ${row.external_affiliate_id ? '' : styles.muted}`}>
                      {row.external_affiliate_id ?? '—'}
                    </span>
                  </td>
                  <td className={styles.num}>
                    <b>{users.total}</b> <span className={styles.sub}>· {users.active} active</span>
                  </td>
                  <td className={`${styles.colCreated} ${styles.muted}`}>{row.createdLabel}</td>
                  <td className={styles.num}>
                    <span className={styles.actionCluster}>
                      <DeleteRecordButton resource="affiliates" id={row.id} name={row.name} kind="partner" />
                      <Link className={styles.openLink} href={`/affiliates/${row.id}`} onClick={(event) => event.stopPropagation()}>
                        Open →
                      </Link>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className={styles.cards} aria-label="Affiliate companies">
        {rows.map((row) => {
          const users = usersSummary(row);
          return (
            <li key={row.id}>
              <Link className={styles.mCard} href={`/affiliates/${row.id}`}>
                <span className={styles.mCardTop}>
                  <b>{row.name}</b>
                  <StatusPill status={row.status} />
                </span>
                <span className={styles.sub}>{row.company_email ?? '—'}</span>
                <span className={styles.sub}>Manager {row.manager_dba || '—'}</span>
                <span className={styles.sub}>
                  <span className={styles.mono}>{row.external_affiliate_id ?? '—'}</span> · {users.total} users ({users.active} active)
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <dialog
        ref={dialogRef}
        className={styles.drawer}
        aria-labelledby="aff-drawer-title"
        onClose={(event) => {
          // React bubbles `close` from nested dialogs (e.g. a confirm); only handle our own.
          if (event.target === event.currentTarget) setSelectedId(null);
        }}
        onClick={(event) => {
          // A click on the backdrop targets the dialog element itself.
          if (event.target === event.currentTarget) close();
        }}
      >
        {selected ? (
          <div className={styles.drawerInner}>
            <div className={styles.drawerHead}>
              <div className={styles.drawerTitle}>
                <span className={styles.eyebrow}>Affiliate</span>
                <h2 id="aff-drawer-title">{selected.name}</h2>
                <span className={styles.muted}>{selected.legal_name || 'No legal name'}</span>
              </div>
              <button type="button" className={`${styles.btn} ${styles.btnSm}`} onClick={close} autoFocus>
                Close
              </button>
            </div>
            <div className={styles.titleRow}>
              <StatusPill status={selected.status} />
              <span className={`${styles.mono} ${styles.sub}`}>
                {selected.external_affiliate_id ?? 'No external ID'} · {selected.id.slice(0, 8)}
              </span>
            </div>
            <dl className={styles.kv}>
              <dt>Email</dt>
              <dd>{selected.company_email ?? '—'}</dd>
              <dt>Contact</dt>
              <dd>{selected.primary_contact_name || '—'}</dd>
              <dt>Manager</dt>
              <dd>{selected.manager_dba || '—'}</dd>
              <dt>Address</dt>
              <dd>{selected.company_address || '—'}</dd>
              <dt>Created</dt>
              <dd>{selected.createdLabel}</dd>
            </dl>
            <div>
              <span className={styles.eyebrow}>Portal users · {selected.users?.length ?? 0}</span>
              {(selected.users?.length ?? 0) === 0 ? (
                <p className={styles.note}>No users yet.</p>
              ) : (
                <ul className={styles.userList}>
                  {selected.users!.map((user) => (
                    <li key={user.id} className={styles.userListRow}>
                      <span className={styles.ellipsis}>{user.email ?? user.display_name ?? '—'}</span>
                      <b className={user.is_active ? styles['tone-active'] : styles['tone-inactive']} style={{ color: 'var(--tone)' }}>
                        {user.is_active ? 'Active' : 'Inactive'}
                      </b>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {selected.internal_notes ? (
              <div className={styles.noteBox}>
                <span>INTERNAL NOTE · ADMIN ONLY</span>
                <p>{selected.internal_notes}</p>
              </div>
            ) : null}
            <div className={styles.drawerActions}>
              <Link className={styles.btnInk} href={`/affiliates/${selected.id}`}>
                Open affiliate
              </Link>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
