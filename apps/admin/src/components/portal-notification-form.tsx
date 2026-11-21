'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { validateAffiliateNotificationWrite } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/portal/notifications/portal-notifications.module.css';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';
import {
  NOTIFICATIONS_COPY,
  VERIFICATION_LABEL,
  deliveryChecklist,
  effectiveStatus,
  portalNotificationPayload,
  type PortalNotificationView,
} from '@/lib/affiliate-portal/notifications-view';

const E164_HINT = 'International format with country code, e.g. +31612345678';

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Saving…' : 'Save preferences'}
    </button>
  );
}

const TONE_CLASS = { ok: styles.statusOk, off: styles.statusOff, warn: styles.statusWarn, bad: styles.statusBad } as const;

/**
 * WhatsApp preference form (whatsapp_enabled + whatsapp_number, exactly what PUT
 * /api/affiliate/notifications takes) with the live effective status and checklist.
 * Verification and suspension are read-only here; they come from the saved settings.
 * `main` renders under the form and `aside` under the checklist (server-rendered content).
 */
export function PortalNotificationForm({
  action,
  saved,
  brand,
  serverError,
  main,
  aside,
}: {
  action: (formData: FormData) => Promise<void>;
  saved: PortalNotificationView;
  brand: string;
  serverError?: string | null;
  main?: ReactNode;
  aside?: ReactNode;
}) {
  const [enabled, setEnabled] = useState(saved.whatsapp_enabled);
  const [number, setNumber] = useState(saved.whatsapp_number ?? '');
  // Client check result. A server error arrives as a prop after the redirect back (the form
  // may keep its state across that redirect, so it can't be an initial state value).
  const [clientError, setError] = useState<string | null>(null);
  const error = clientError ?? serverError ?? null;

  const draft = { whatsapp_enabled: enabled, whatsapp_number: number.trim() || null };
  const check = validateAffiliateNotificationWrite(draft);
  const numberError = number.trim() && !check.ok && /E\.164/.test(check.error) ? check.error : null;
  const live = { ...draft, verification_status: saved.verification_status, admin_suspended: saved.admin_suspended };
  const status = effectiveStatus(live, brand);
  const checklist = deliveryChecklist(live, brand);
  const dirty = enabled !== saved.whatsapp_enabled || (number.trim() || null) !== saved.whatsapp_number;
  const verification = VERIFICATION_LABEL[saved.verification_status];

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const parsed = validateAffiliateNotificationWrite(portalNotificationPayload(new FormData(event.currentTarget)));
    if (!parsed.ok) {
      event.preventDefault();
      setError(parsed.error);
    }
  }

  return (
    <div className={ui.split}>
      <div className={ui.col}>
        <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.card} aria-labelledby="pn-title">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="pn-title">
              WhatsApp notifications
            </h2>
          </div>
          <div className={styles.switchRow}>
            <span className={styles.switchText}>
              <b>Get WhatsApp messages</b>
              <span className={ui.sub}>Get a message when your leads are sold or your payout changes.</span>
            </span>
            <label className={styles.switch}>
              <input
                type="checkbox"
                role="switch"
                name="whatsapp_enabled"
                value="true"
                checked={enabled}
                onChange={(e) => {
                  setEnabled(e.target.checked);
                  setError(null);
                }}
                aria-label="WhatsApp notifications"
              />
              <span aria-hidden="true" />
            </label>
          </div>

          <div className={`${styles.status} ${TONE_CLASS[status.tone]}`} role="status" aria-live="polite">
            <b>{status.title}</b>
            <span>{status.detail}</span>
          </div>
          {saved.admin_suspended ? (
            <p className={styles.override}>
              {NOTIFICATIONS_COPY.adminOverrideNote} Contact your account manager for details.
            </p>
          ) : null}

          <label className={ui.field} htmlFor="pn-number">
            <span className={ui.fieldLabel}>
              WhatsApp number{enabled ? ' *' : ''}
              {saved.whatsapp_number ? (
                <span className={`${ui.pill} ${ui[verification.tone]}`}>{verification.text}</span>
              ) : null}
            </span>
            <input
              id="pn-number"
              name="whatsapp_number"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={16}
              value={number}
              onChange={(e) => {
                setNumber(e.target.value);
                setError(null);
              }}
              placeholder="+31612345678"
              aria-invalid={numberError ? true : undefined}
              aria-describedby="pn-number-hint"
              className={`${ui.input} ${ui.inputMono}`}
            />
            <span id="pn-number-hint" className={numberError ? ui.fieldError : ui.fieldHint}>
              {numberError ?? E164_HINT}
            </span>
          </label>

          {error ? (
            <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
              <b>Couldn’t save.</b>
              <span>{error}</span>
            </p>
          ) : null}
          <div className={ui.formFoot}>
            <SaveButton />
            {dirty ? <span className={ui.note}>Unsaved changes</span> : null}
          </div>
        </form>
        {main}
      </div>

      <div className={ui.col}>
        <section className={ui.card} aria-labelledby="pn-when">
          <h2 className={ui.cardTitle} id="pn-when">
            You get messages when
          </h2>
          <ul className={styles.checklist}>
            {checklist.map((item) => (
              <li key={item.title} className={item.ok ? styles.checkOk : styles.checkBad}>
                <b aria-hidden="true">{item.ok ? '✓' : '✕'}</b>
                <span>
                  <b>{item.title}</b>
                  <span className={ui.sub}>{item.detail}</span>
                </span>
                <span className="afx-visually-hidden">{item.ok ? 'Yes' : 'Not yet'}</span>
              </li>
            ))}
          </ul>
          <p className={ui.note}>All of these must be true. An administrator suspension always wins, even when everything else is on.</p>
        </section>
        {aside}
      </div>
    </div>
  );
}
