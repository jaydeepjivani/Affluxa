'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { useFormStatus } from 'react-dom';
import { canTransitionCampaignStatus, type CampaignStatus } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/campaigns/campaigns.module.css';

const ACTIONS: Array<{ status: CampaignStatus; label: string }> = [
  { status: 'active', label: 'Activate' },
  { status: 'paused', label: 'Pause' },
  { status: 'archived', label: 'Archive' },
];

function ConfirmArchive({ dialogRef }: { dialogRef: RefObject<HTMLDialogElement | null> }) {
  const { pending } = useFormStatus();
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && !pending) dialogRef.current?.close();
    wasPending.current = pending;
  }, [pending, dialogRef]);
  return (
    <button type="submit" name="status" value="archived" className={`${ui.btn} ${ui.btnDanger}`} disabled={pending}>
      {pending ? 'Working…' : 'Archive'}
    </button>
  );
}

function StatusSubmit({ status, label, disabled, title }: { status: CampaignStatus; label: string; disabled: boolean; title: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name="status" value={status} className={ui.btn} disabled={disabled || pending} title={title}>
      {label}
    </button>
  );
}

/**
 * Activate / Pause / Archive. Posts `id` + `status` to setCampaignStatusAction as
 * before; only transitions the server allows are enabled, and Archive (terminal)
 * asks for confirmation.
 */
export function CampaignLifecycle({
  action,
  campaignId,
  campaignName,
  current,
}: {
  action: (formData: FormData) => Promise<void>;
  campaignId: string;
  campaignName: string;
  current: CampaignStatus;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  return (
    <form action={action} className={styles.lifeButtons}>
      <input type="hidden" name="id" value={campaignId} />
      {ACTIONS.map(({ status, label }) => {
        const allowed = status !== current && canTransitionCampaignStatus(current, status);
        const title = status === current ? `Already ${status}` : allowed ? `Move to ${status}` : `Not allowed from ${current}`;
        if (status === 'archived') {
          return (
            <button
              key={status}
              type="button"
              className={`${ui.btn} ${ui.btnDangerOutline}`}
              disabled={!allowed}
              title={title}
              aria-haspopup="dialog"
              onClick={() => dialogRef.current?.showModal()}
            >
              {label}
            </button>
          );
        }
        return <StatusSubmit key={status} status={status} label={label} disabled={!allowed} title={title} />;
      })}
      <dialog ref={dialogRef} className={ui.dialog} aria-labelledby="cmp-archive-title">
        <h2 id="cmp-archive-title">Archive this campaign? Archived is terminal.</h2>
        <p>
          <b>{campaignName}</b> can no longer be activated or receive traffic after archiving.
        </p>
        <div className={ui.dialogActions}>
          <button type="button" className={ui.btn} onClick={() => dialogRef.current?.close()}>
            Cancel
          </button>
          <ConfirmArchive dialogRef={dialogRef} />
        </div>
      </dialog>
    </form>
  );
}
