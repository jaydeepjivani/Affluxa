'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import styles from '@/app/clear-ui.module.css';
import local from '@/app/assignments/assignments.module.css';
import type { AssignmentRow } from '@/lib/affiliate-campaigns/assignment-view';
import type { ActiveRotatorOffer } from '@/lib/rotators/rotator-service';
import type { ActivityLogEntry } from '@/lib/activity/activity-log';
import { ActivityLogTable } from './activity-log-table';
import { AssignmentPartnerLinks } from './assignment-partner-links';
import { AssignmentStatusButton } from './assignment-status-button';
import { DeleteRecordButton } from './delete-record-button';

export type AssignmentHistoryEntry = ActivityLogEntry;

function Pill({ status }: { status: string }) {
  const tone = status === 'active' ? 'tone-active' : status === 'suspended' || status === 'paused' ? 'tone-suspended' : 'tone-inactive';
  return <span className={`${styles.pill} ${styles[tone]}`}>{status.charAt(0).toUpperCase() + status.slice(1)}</span>;
}

function refTone(status: string | undefined): string {
  return status === 'active' ? styles['tone-active'] : status === 'suspended' || status === 'paused' ? styles['tone-suspended'] : styles['tone-inactive'];
}

const affiliateName = (row: AssignmentRow) => row.affiliate?.name ?? `${row.affiliate_id.slice(0, 8)}…`;
const campaignName = (row: AssignmentRow) => row.campaign?.name ?? `${row.campaign_id.slice(0, 8)}…`;

/** Assignments table (cards on phones) with a details drawer. */
export function AssignmentsTable({
  rows,
  statusAction,
  history,
  offers = [],
  origin = '',
  trackingHosts = {},
  timeZone = 'UTC',
}: {
  rows: AssignmentRow[];
  statusAction: (formData: FormData) => Promise<void>;
  /** Audit entries per assignment id; null when the viewer may not read the audit log. */
  history: Record<string, AssignmentHistoryEntry[]> | null;
  /** Active rotators attached to campaigns, used to build the partner link. */
  offers?: ActiveRotatorOffer[];
  /** Public origin without a trailing slash. Used when a campaign has no tracking domain. */
  origin?: string;
  /** Assigned tracking hostnames keyed by campaign id. */
  trackingHosts?: Record<string, string>;
  /** Platform timezone for the history from/to filters. */
  timeZone?: string;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const selected = rows.find((row) => row.id === selectedId) ?? null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selectedId && selected && !dialog.open) dialog.showModal();
    // After a status change the page reloads; close if the row is no longer listed.
    if (selectedId && !selected && dialog.open) dialog.close();
  }, [selectedId, selected]);

  const open = (id: string) => {
    if (window.getSelection()?.toString()) return;
    setSelectedId(id);
  };
  const close = () => dialogRef.current?.close();

  return (
    <>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <caption className="afx-visually-hidden">Assignments</caption>
          <colgroup>
            <col style={{ width: '21%' }} />
            <col style={{ width: '22%' }} />
            <col style={{ width: '104px' }} />
            <col style={{ width: '14%' }} />
            <col className={local.colEffective} style={{ width: '16%' }} />
            <col className={styles.colCreated} style={{ width: '108px' }} />
            <col style={{ width: '112px' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Affiliate</th>
              <th scope="col">Campaign</th>
              <th scope="col">Status</th>
              <th scope="col">Payout override</th>
              <th scope="col" className={local.colEffective}>
                Effective payout
              </th>
              <th scope="col" className={styles.colCreated}>
                Updated
              </th>
              <th scope="col">
                <span className="afx-visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={row.id === selectedId ? styles.rowActive : undefined} onClick={() => open(row.id)}>
                <td>
                  <button
                    type="button"
                    className={styles.rowButton}
                    aria-haspopup="dialog"
                    aria-label={`Details for ${affiliateName(row)} → ${campaignName(row)}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      setSelectedId(row.id);
                    }}
                  >
                    <b className={styles.ellipsis}>{affiliateName(row)}</b>
                    <span className={`${styles.sub} ${styles.mono} ${styles.ellipsis}`}>
                      {row.affiliate_id.slice(0, 8)}
                      {row.affiliate ? (
                        <>
                          {' · '}
                          <span className={refTone(row.affiliate.status)} style={{ color: 'var(--tone)' }}>
                            {row.affiliate.status}
                          </span>
                        </>
                      ) : null}
                    </span>
                  </button>
                </td>
                <td>
                  <b className={styles.ellipsis} style={{ fontWeight: 600 }}>
                    {campaignName(row)}
                  </b>
                  <span className={`${styles.sub} ${styles.mono} ${styles.ellipsis}`}>
                    {row.campaign_id.slice(0, 8)}
                    {row.campaign ? (
                      <>
                        {' · '}
                        <span className={refTone(row.campaign.status)} style={{ color: 'var(--tone)' }}>
                          {row.campaign.status}
                        </span>
                      </>
                    ) : null}
                  </span>
                </td>
                <td>
                  <Pill status={row.status} />
                </td>
                <td className={row.payout_amount == null ? styles.muted : local.tabular}>{row.overrideLabel}</td>
                <td className={local.colEffective}>
                  <b className={`${styles.ellipsis} ${local.tabular}`}>{row.effectiveLabel}</b>
                  <span className={styles.sub}>{row.hasOverride ? 'override' : 'campaign default'}</span>
                </td>
                <td className={`${styles.colCreated} ${styles.muted}`}>{row.updatedLabel}</td>
                <td className={styles.num}>
                  <span className={styles.actionCluster}>
                    <AssignmentStatusButton
                      action={statusAction}
                      assignmentId={row.id}
                      status={row.status}
                      pairLabel={`${affiliateName(row)} → ${campaignName(row)}`}
                    />
                    <DeleteRecordButton
                      resource="assignments"
                      id={row.id}
                      name={`${affiliateName(row)} → ${campaignName(row)}`}
                      kind="assignment"
                    />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className={styles.cards} aria-label="Assignments">
        {rows.map((row) => (
          <li
            key={row.id}
            className={styles.mCard}
            onClick={(event) => {
              if ((event.target as HTMLElement).closest('button, a')) return;
              open(row.id);
            }}
          >
            <span className={styles.mCardTop}>
              <b className={styles.ellipsis}>{affiliateName(row)}</b>
              <Pill status={row.status} />
            </span>
            <span>→ {campaignName(row)}</span>
            <div className={local.mCardFoot}>
              <span className={styles.sub}>
                {row.effectiveLabel} · {row.hasOverride ? 'override' : 'campaign default'}
              </span>
              <AssignmentStatusButton
                action={statusAction}
                assignmentId={row.id}
                status={row.status}
                pairLabel={`${affiliateName(row)} → ${campaignName(row)}`}
              />
            </div>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        className={styles.drawer}
        aria-labelledby="asg-drawer-title"
        onClose={(event) => {
          // React bubbles `close` from nested dialogs (e.g. a confirm); only handle our own.
          if (event.target === event.currentTarget) setSelectedId(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        {selected ? (
          <div className={styles.drawerInner}>
            <div className={styles.drawerHead}>
              <div className={styles.drawerTitle}>
                <span className={styles.eyebrow}>
                  Assignment · <span className={styles.mono}>{selected.id.slice(0, 8)}</span>
                </span>
                <h2 id="asg-drawer-title">{affiliateName(selected)}</h2>
                <span>→ {campaignName(selected)}</span>
              </div>
              <button type="button" className={`${styles.btn} ${styles.btnSm}`} onClick={close} autoFocus>
                Close
              </button>
            </div>
            <div className={styles.titleRow}>
              <Pill status={selected.status} />
              <span className={styles.sub}>
                {selected.status === 'active' ? 'Visible to the affiliate' : 'Hidden from the affiliate'}
              </span>
            </div>
            <div className={local.payoutPair}>
              <div>
                <span>Campaign default</span>
                <b>{selected.defaultLabel}</b>
              </div>
              <div className={local.payoutPairAccent}>
                <span>Effective payout</span>
                <b>{selected.effectiveLabel}</b>
              </div>
            </div>
            <AssignmentPartnerLinks
              affiliateId={selected.affiliate_id}
              campaignId={selected.campaign_id}
              affiliateCode={selected.affiliate?.short_code}
              campaignCode={selected.campaign?.short_code}
              offers={offers}
              origin={origin}
              trackingHost={trackingHosts[selected.campaign_id] ?? ''}
            />
            <dl className={styles.kv}>
              <dt>Override</dt>
              <dd>{selected.overrideLabel}</dd>
              <dt>Model override</dt>
              <dd>{selected.payout_model ?? 'Campaign default'}</dd>
              <dt>Permissions</dt>
              <dd className={styles.mono}>{Object.keys(selected.permissions ?? {}).length ? JSON.stringify(selected.permissions) : '{}'}</dd>
              <dt>Notes</dt>
              <dd>{selected.notes || '—'}</dd>
              <dt>Updated</dt>
              <dd>{selected.updatedLabel}</dd>
            </dl>
            {history ? (
              <div>
                <span className={styles.eyebrow}>History · audit log</span>
                <ActivityLogTable
                  key={selected.id}
                  entries={history[selected.id] ?? []}
                  timeZone={timeZone}
                  caption="Assignment history"
                  emptyMessage="No changes in the recent audit history."
                />
              </div>
            ) : null}
            <div className={styles.drawerActions}>
              <AssignmentStatusButton
                action={statusAction}
                assignmentId={selected.id}
                status={selected.status}
                pairLabel={`${affiliateName(selected)} → ${campaignName(selected)}`}
                block
              />
              <Link
                className={styles.btn}
                href={`/assignments/new?affiliate_id=${selected.affiliate_id}&campaign_id=${selected.campaign_id}`}
              >
                Edit override
              </Link>
            </div>
            <Link className={styles.cardLink} href={`/affiliates/${selected.affiliate_id}`}>
              Open affiliate →
            </Link>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
