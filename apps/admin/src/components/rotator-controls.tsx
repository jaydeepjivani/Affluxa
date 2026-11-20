'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { useFormStatus } from 'react-dom';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/rotators/rotators.module.css';

const ACTIONS = [
  { status: 'active', label: 'Resume / activate' },
  { status: 'paused', label: 'Pause' },
] as const;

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

function StatusSubmit({ status, label, current }: { status: string; label: string; current: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name="status"
      value={status}
      className={status === 'active' ? ui.btnPrimary : ui.btn}
      disabled={pending || status === current}
      title={status === current ? `Already ${status}` : undefined}
    >
      {label}
    </button>
  );
}

/**
 * Resume / activate, Pause and Archive. Posts `id` + `status` to
 * setRotatorStatusAction as before; Archive asks for confirmation first.
 */
export function RotatorControls({
  action,
  rotatorId,
  rotatorName,
  slug,
  current,
}: {
  action: (formData: FormData) => Promise<void>;
  rotatorId: string;
  rotatorName: string;
  slug: string;
  current: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  return (
    <form action={action} className={styles.controls}>
      <input type="hidden" name="id" value={rotatorId} />
      {ACTIONS.map(({ status, label }) => (
        <StatusSubmit key={status} status={status} label={label} current={current} />
      ))}
      <button
        type="button"
        className={`${ui.btn} ${ui.btnDangerOutline}`}
        disabled={current === 'archived'}
        title={current === 'archived' ? 'Already archived' : undefined}
        aria-haspopup="dialog"
        onClick={() => dialogRef.current?.showModal()}
      >
        Archive
      </button>
      <dialog ref={dialogRef} className={ui.dialog} aria-labelledby="rot-archive-title">
        <h2 id="rot-archive-title">Archive this rotator?</h2>
        <p>
          <b>{rotatorName}</b> stops routing: <span className={ui.mono}>/r/{slug}</span> won&apos;t redirect while archived.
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
