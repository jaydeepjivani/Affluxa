'use client';

import { useId, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import ui from '@/app/clear-ui.module.css';

type Action = (formData: FormData) => Promise<void>;
type Kind = 'rotate' | 'revoke';

const COPY: Record<Kind, { title: string; body: string; confirm: string }> = {
  rotate: {
    title: 'Rotate this key?',
    body: 'The current key is revoked immediately and a new key is issued. Its secret is shown once — update CI4 right away or its calls will fail with 401.',
    confirm: 'Rotate key',
  },
  revoke: {
    title: 'Revoke this key?',
    body: 'CI4 calls signed with this key are refused with 401 “Invalid or revoked integration key.” This cannot be undone.',
    confirm: 'Revoke key',
  },
};

function ConfirmButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`${ui.btn} ${ui.btnDanger}`} disabled={pending}>
      {pending ? 'Working…' : label}
    </button>
  );
}

/**
 * Rotate / Revoke for one active key, each behind a confirm dialog. The dialog's form
 * posts the same hidden fields as before (integration_id, key_row_id).
 */
export function IntegrationKeyActions({
  integrationId,
  keyRowId,
  keyId,
  rotateAction,
  revokeAction,
}: {
  integrationId: string;
  keyRowId: string;
  keyId: string;
  rotateAction: Action;
  revokeAction: Action;
}) {
  const [kind, setKind] = useState<Kind>('rotate');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const copy = COPY[kind];
  const ask = (next: Kind) => {
    setKind(next);
    dialogRef.current?.showModal();
  };

  return (
    <>
      <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={() => ask('rotate')} aria-haspopup="dialog">
          Rotate
        </button>
        <button type="button" className={`${ui.btn} ${ui.btnSm} ${ui.btnDangerOutline}`} onClick={() => ask('revoke')} aria-haspopup="dialog">
          Revoke
        </button>
      </span>
      <dialog ref={dialogRef} className={ui.dialog} aria-labelledby={titleId}>
        <form action={kind === 'rotate' ? rotateAction : revokeAction}>
          <input type="hidden" name="integration_id" value={integrationId} />
          <input type="hidden" name="key_row_id" value={keyRowId} />
          <h2 id={titleId}>{copy.title}</h2>
          <p>
            <code className={ui.mono} style={{ overflowWrap: 'anywhere' }}>
              {keyId}
            </code>
          </p>
          <p style={{ marginTop: 8 }}>{copy.body}</p>
          <div className={ui.dialogActions}>
            <button type="button" className={ui.btn} onClick={() => dialogRef.current?.close()}>
              Cancel
            </button>
            <ConfirmButton label={copy.confirm} />
          </div>
        </form>
      </dialog>
    </>
  );
}
