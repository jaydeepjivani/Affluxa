'use client';

import { useState } from 'react';
import ui from '@/app/clear-ui.module.css';
import { confirmAction, notifyError, notifySuccess } from '@/components/sweet-alert';

/**
 * Confirms, deletes one record, tells the user, and relies on the API to
 * write the audit log. `redirectTo` leaves a detail page; otherwise the
 * current list refreshes.
 */
export function DeleteRecordButton({
  resource,
  id,
  name,
  kind,
  redirectTo,
}: {
  resource: string;
  id: string;
  name: string;
  kind: string;
  redirectTo?: string;
}) {
  const [pending, setPending] = useState(false);
  const label = name.trim() || kind;

  return (
    <button
      type="button"
      className={`${ui.btn} ${ui.btnSm} ${ui.btnDanger}`}
      disabled={pending}
      aria-label={`Delete ${kind} ${label}`}
      onClick={async (event) => {
        event.preventDefault();
        event.stopPropagation();
        const confirmed = await confirmAction({
          title: `Delete this ${kind}?`,
          text: `“${label}” will be removed from the list. The deletion is written to the audit log.`,
          confirmText: 'Delete',
          danger: true,
        });
        if (!confirmed) return;
        setPending(true);
        try {
          const response = await fetch(`/api/records/${resource}/${encodeURIComponent(id)}`, {
            method: 'DELETE',
          });
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          if (!response.ok) {
            setPending(false);
            await notifyError('Could not delete', body.error || `Could not delete this ${kind}.`);
            return;
          }
          await notifySuccess('Deleted', `${label} was deleted. The deletion was written to the audit log.`);
          if (redirectTo) window.location.assign(redirectTo);
          else window.location.reload();
        } catch {
          setPending(false);
          await notifyError('Could not delete', `Could not delete this ${kind}.`);
        }
      }}
    >
      {pending ? 'Deleting…' : 'Delete'}
    </button>
  );
}
