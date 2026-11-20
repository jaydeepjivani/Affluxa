'use client';

import { useFormStatus } from 'react-dom';
import ui from '@/app/clear-ui.module.css';

/** Pause / Resume submit button for an endpoint card (form + server action are rendered by the page). */
export function PortalPostbackToggleButton({ active, name }: { active: boolean; name: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={`${active ? ui.btnDangerOutline : ui.btn} ${ui.btnSm}`}
      disabled={pending}
      aria-label={`${active ? 'Pause' : 'Resume'} ${name}`}
    >
      {pending ? 'Saving…' : active ? 'Pause' : 'Resume'}
    </button>
  );
}
