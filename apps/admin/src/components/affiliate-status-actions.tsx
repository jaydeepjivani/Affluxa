'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { useFormStatus } from 'react-dom';
import styles from '@/app/affiliates/affiliates.module.css';

const STATUSES = [
  { value: 'active', label: 'Activate' },
  { value: 'suspended', label: 'Suspend' },
  { value: 'inactive', label: 'Deactivate' },
] as const;

type Status = (typeof STATUSES)[number]['value'];

const CONFIRM: Record<Exclude<Status, 'active'>, { title: string; text: string; button: string }> = {
  suspended: {
    title: 'Suspend this affiliate?',
    text: 'Linked portal users are marked inactive and lose access. Activating the company later does not re-enable them automatically.',
    button: 'Suspend',
  },
  inactive: {
    title: 'Deactivate this affiliate?',
    text: 'Linked portal users are marked inactive and lose access. Activating the company later does not re-enable them automatically.',
    button: 'Deactivate',
  },
};

/** Confirm button that disables while submitting and closes the dialog once the action is done. */
function ConfirmSubmit({
  dialogRef,
  status,
  label,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  status: string;
  label: string;
}) {
  const { pending } = useFormStatus();
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && !pending) dialogRef.current?.close();
    wasPending.current = pending;
  }, [pending, dialogRef]);
  return (
    <button type="submit" name="status" value={status} className={`${styles.btn} ${styles.btnDanger}`} disabled={pending}>
      {pending ? 'Working…' : label}
    </button>
  );
}

/**
 * Quick status buttons. Posts `id` + `status` to setAffiliateStatusAction like
 * before; suspend/deactivate ask for confirmation first.
 */
export function AffiliateStatusActions({
  action,
  affiliateId,
  affiliateName,
  current,
}: {
  action: (formData: FormData) => Promise<void>;
  affiliateId: string;
  affiliateName: string;
  current: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState<Exclude<Status, 'active'> | null>(null);
  const confirm = pending ? CONFIRM[pending] : null;

  return (
    <form action={action} className={styles.statusGrid}>
      <input type="hidden" name="id" value={affiliateId} />
      {STATUSES.map((status) => {
        const pressed = current === status.value;
        const toneClass = styles[`tone-${status.value}`];
        if (status.value === 'active') {
          return (
            <button
              key={status.value}
              type="submit"
              name="status"
              value="active"
              className={`${styles.statusBtn} ${toneClass}`}
              aria-pressed={pressed}
            >
              {status.label}
            </button>
          );
        }
        return (
          <button
            key={status.value}
            type="button"
            className={`${styles.statusBtn} ${toneClass}`}
            aria-pressed={pressed}
            aria-haspopup="dialog"
            onClick={() => {
              setPending(status.value);
              dialogRef.current?.showModal();
            }}
          >
            {status.label}
          </button>
        );
      })}
      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby="aff-status-confirm-title"
        onClose={() => setPending(null)}
      >
        <h2 id="aff-status-confirm-title">{confirm?.title}</h2>
        <p>
          <b>{affiliateName}</b> — {confirm?.text}
        </p>
        <div className={styles.dialogActions}>
          <button type="button" className={styles.btn} onClick={() => dialogRef.current?.close()}>
            Cancel
          </button>
          {pending && confirm ? <ConfirmSubmit dialogRef={dialogRef} status={pending} label={confirm.button} /> : null}
        </div>
      </dialog>
    </form>
  );
}
