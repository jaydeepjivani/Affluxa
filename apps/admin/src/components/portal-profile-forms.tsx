'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { validateAffiliateProfileUpdate, validatePasswordChange } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/portal/profile/page.module.css';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';
import { DISPLAY_NAME_MAX, passwordRules } from '@/lib/affiliate-portal/profile-view';

type Action = (formData: FormData) => Promise<void>;

function Submit({ label, pendingLabel, disabled = false }: { label: string; pendingLabel: string; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending || disabled}>
      {pending ? pendingLabel : label}
    </button>
  );
}

/**
 * Display name (the only editable profile field). Posts display_name to
 * updateDisplayNameAction; checked with validateAffiliateProfileUpdate first. The sign-in
 * email is shown read-only and is not part of the form data.
 */
export function PortalDisplayNameForm({
  action,
  saved,
  email,
  product = 'Affluxa',
}: {
  action: Action;
  saved: string;
  email: string | null;
  product?: string;
}) {
  const [name, setName] = useState(saved);
  const [error, setError] = useState<string | null>(null);
  const dirty = name !== saved;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const parsed = validateAffiliateProfileUpdate({ display_name: name });
    if (!parsed.ok) {
      event.preventDefault();
      setError(parsed.error);
    }
  }

  return (
    <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.col}>
      <label className={ui.field} htmlFor="pf-name">
        <span className={ui.fieldLabel}>
          Display name
          <span className={`${ui.fieldHint} ${ui.pushRight}`}>
            {name.length} / {DISPLAY_NAME_MAX}
          </span>
        </span>
        <input
          id="pf-name"
          name="display_name"
          value={name}
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="name"
          aria-invalid={error ? true : undefined}
          aria-describedby="pf-name-hint"
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          className={ui.input}
        />
        <span id="pf-name-hint" className={error ? ui.fieldError : ui.fieldHint}>
          {error ?? `Shown in the portal and on messages from ${product}. Leave empty to use your sign-in email.`}
        </span>
      </label>
      <label className={ui.field} htmlFor="pf-email">
        <span className={ui.fieldLabel}>
          Sign-in email <span aria-hidden="true">🔒</span>
        </span>
        <input id="pf-email" value={email ?? '—'} readOnly aria-readonly="true" className={`${ui.input} ${styles.readOnly}`} />
        <span className={ui.fieldHint}>Read-only. Ask your account manager to change the email you sign in with.</span>
      </label>
      <div className={ui.formFoot}>
        <Submit label="Save display name" pendingLabel="Saving…" disabled={!dirty} />
        {dirty ? (
          <>
            <button
              type="button"
              className={ui.btn}
              onClick={() => {
                setName(saved);
                setError(null);
              }}
            >
              Discard
            </button>
            <span className={`${ui.note} ${ui.pushRight}`}>Unsaved changes</span>
          </>
        ) : null}
      </div>
    </form>
  );
}

/**
 * Change password. Posts current_password and new_password to changePasswordAction
 * (the same payload as PUT /api/affiliate/profile); checked with validatePasswordChange
 * first. The confirmation field has no name and never leaves the browser. Inputs start
 * empty and are never prefilled.
 */
export function PortalPasswordForm({ action }: { action: Action }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const type = show ? 'text' : 'password';
  const rules = passwordRules(current, next, confirm);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const parsed = validatePasswordChange({ current_password: current, new_password: next });
    const problem = !parsed.ok ? parsed.error : next !== confirm ? 'The two new passwords don’t match.' : null;
    if (problem) {
      event.preventDefault();
      setError(problem);
    }
  }

  const clear = () => setError(null);

  return (
    <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.col}>
      <label className={ui.field} htmlFor="pw-current">
        Current password
        <input
          id="pw-current"
          name="current_password"
          type={type}
          autoComplete="current-password"
          value={current}
          aria-invalid={error?.startsWith('current_password') ? true : undefined}
          onChange={(event) => {
            setCurrent(event.target.value);
            clear();
          }}
          className={ui.input}
        />
      </label>
      <div className={ui.grid2}>
        <div className={ui.field}>
          <span className={ui.fieldLabel}>
            <label htmlFor="pw-new">New password</label>
            <button type="button" className={`${ui.btnGhost} ${ui.btnSm} ${ui.pushRight} ${styles.labelToggle}`} onClick={() => setShow((value) => !value)} aria-pressed={show}>
              {show ? 'Hide' : 'Show'}
            </button>
          </span>
          <input
            id="pw-new"
            name="new_password"
            type={type}
            autoComplete="new-password"
            value={next}
            aria-invalid={error?.startsWith('new_password') ? true : undefined}
            aria-describedby="pw-rules"
            onChange={(event) => {
              setNext(event.target.value);
              clear();
            }}
            className={ui.input}
          />
        </div>
        <label className={ui.field} htmlFor="pw-confirm">
          Confirm new password
          <input
            id="pw-confirm"
            type={type}
            autoComplete="new-password"
            value={confirm}
            aria-invalid={error?.includes('match') ? true : undefined}
            onChange={(event) => {
              setConfirm(event.target.value);
              clear();
            }}
            className={ui.input}
          />
        </label>
      </div>
      <ul className={styles.rules} id="pw-rules" aria-label="Password rules">
        {rules.map((rule) => (
          <li key={rule.key} className={rule.ok ? styles.ruleOk : undefined}>
            <span aria-hidden="true">{rule.ok ? '✓' : '○'}</span> {rule.label}
            <span className={styles.srOnly}>{rule.ok ? ' (met)' : ' (not met yet)'}</span>
          </li>
        ))}
      </ul>
      {error ? (
        <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
          <b>Couldn&apos;t change password.</b>
          <span>{error}</span>
        </p>
      ) : null}
      <div className={ui.formFoot}>
        <Submit label="Update password" pendingLabel="Updating…" />
        <Link href="/reset-password" className={`${ui.cardLink} ${ui.pushRight}`}>
          Forgot your current password?
        </Link>
      </div>
    </form>
  );
}
