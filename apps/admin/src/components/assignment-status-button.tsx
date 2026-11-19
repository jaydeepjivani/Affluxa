'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { useFormStatus } from 'react-dom';
import styles from '@/app/clear-ui.module.css';

function ConfirmUnassign({ dialogRef }: { dialogRef: RefObject<HTMLDialogElement | null> }) {
  const { pending } = useFormStatus();
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && !pending) dialogRef.current?.close();
    wasPending.current = pending;
  }, [pending, dialogRef]);
  return (
    <button type="submit" name="status" value="inactive" className={`${styles.btn} ${styles.btnDanger}`} disabled={pending}>
      {pending ? 'Working…' : 'Unassign'}
    </button>
  );
}

function ActivateButton({ className }: { className: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name="status" value="active" className={className} disabled={pending}>
      {pending ? 'Working…' : 'Activate'}
    </button>
  );
}

/**
 * Unassign / Activate for one assignment. Posts `id` + `status` to
 * setAssignmentStatusAction exactly as before; Unassign asks for confirmation.
 */
export function AssignmentStatusButton({
  action,
  assignmentId,
  status,
  pairLabel,
  block,
}: {
  action: (formData: FormData) => Promise<void>;
  assignmentId: string;
  status: string;
  /** "Affiliate → Campaign", shown in the confirmation. */
  pairLabel: string;
  /** Full-width variant for the drawer. */
  block?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const size = block ? '' : styles.btnSm;
  return (
    <form action={action} onClick={(event) => event.stopPropagation()} className={block ? styles.grow : undefined}>
      <input type="hidden" name="id" value={assignmentId} />
      {status === 'active' ? (
        <>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnDangerOutline} ${size} ${block ? styles.wFull : ''}`}
            aria-haspopup="dialog"
            onClick={() => dialogRef.current?.showModal()}
          >
            Unassign
          </button>
          <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={`unassign-${assignmentId}`}>
            <h2 id={`unassign-${assignmentId}`}>Unassign this affiliate from the campaign?</h2>
            <p>
              <b>{pairLabel}</b> — the affiliate loses access to this campaign and its links. You can activate it again later.
            </p>
            <div className={styles.dialogActions}>
              <button type="button" className={styles.btn} onClick={() => dialogRef.current?.close()}>
                Cancel
              </button>
              <ConfirmUnassign dialogRef={dialogRef} />
            </div>
          </dialog>
        </>
      ) : (
        <ActivateButton className={`${styles.btn} ${size} ${block ? `${styles.btnPrimary} ${styles.wFull}` : ''}`} />
      )}
    </form>
  );
}
