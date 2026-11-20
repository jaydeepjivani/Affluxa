'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { useFormStatus } from 'react-dom';
import type { LandingPageRecord } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/landing-pages/landing-pages.module.css';

/** The saved record as form fields, so a quick action only changes `status`. */
function SavedFields({ page }: { page: LandingPageRecord }) {
  return (
    <>
      <input type="hidden" name="id" value={page.id} />
      <input type="hidden" name="campaign_id" value={page.campaign_id} />
      <input type="hidden" name="label" value={page.label} />
      <input type="hidden" name="destination_url" value={page.destination_url} />
      <input type="hidden" name="labels" value={page.labels.join(', ')} />
      <input type="hidden" name="health_status" value={page.health_status} />
      <input type="hidden" name="health_checked_at" value={page.health_checked_at ?? ''} />
      <input type="hidden" name="health_notes" value={page.health_notes} />
      <input type="hidden" name="external_landing_page_id" value={page.external_landing_page_id ?? ''} />
    </>
  );
}

function ApproveButton({ disabled, title }: { disabled: boolean; title: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name="status" value="approved" className={ui.btnPrimary} disabled={disabled || pending} title={title}>
      {pending ? 'Working…' : 'Approve'}
    </button>
  );
}

function ConfirmDisable({ dialogRef }: { dialogRef: RefObject<HTMLDialogElement | null> }) {
  const { pending } = useFormStatus();
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && !pending) dialogRef.current?.close();
    wasPending.current = pending;
  }, [pending, dialogRef]);
  return (
    <button type="submit" name="status" value="disabled" className={`${ui.btn} ${ui.btnDanger}`} disabled={pending}>
      {pending ? 'Working…' : 'Disable'}
    </button>
  );
}

/**
 * Approve / Disable shortcuts. Each posts the saved landing page with only the
 * status changed to updateLandingPageAction (same validation and audit as Save).
 */
export function LandingQuickActions({
  action,
  page,
  blocked = false,
}: {
  action: (formData: FormData) => Promise<void>;
  page: LandingPageRecord;
  /** True while the main form has unsaved edits (a quick action would discard them). */
  blocked?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const approveBlocked = blocked || page.status === 'approved' || page.health_status === 'down';
  const approveTitle =
    page.status === 'approved' ? 'Already approved' : page.health_status === 'down' ? 'Health is down — fix it before approving' : 'Approve for rotators';
  return (
    <div className={styles.quick}>
      <form action={action}>
        <SavedFields page={page} />
        <ApproveButton disabled={approveBlocked} title={approveTitle} />
      </form>
      <form action={action}>
        <SavedFields page={page} />
        <button
          type="button"
          className={`${ui.btn} ${ui.btnDangerOutline}`}
          disabled={blocked || page.status === 'disabled'}
          aria-haspopup="dialog"
          onClick={() => dialogRef.current?.showModal()}
        >
          Disable
        </button>
        <dialog ref={dialogRef} className={ui.dialog} aria-labelledby="lp-disable-title">
          <h2 id="lp-disable-title">Disable this landing page?</h2>
          <p>
            <b>{page.label}</b> stops being assignable, so rotators can no longer send traffic to it. You can approve it again later.
          </p>
          <div className={ui.dialogActions}>
            <button type="button" className={ui.btn} onClick={() => dialogRef.current?.close()}>
              Cancel
            </button>
            <ConfirmDisable dialogRef={dialogRef} />
          </div>
        </dialog>
      </form>
    </div>
  );
}
