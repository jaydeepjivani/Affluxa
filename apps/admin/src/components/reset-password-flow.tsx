'use client';

import { useActionState, useEffect, useState } from 'react';
import {
  requestPasswordReset,
  updatePassword,
  type AuthActionState,
} from '@/app/auth/actions';
import styles from '@/app/auth.module.css';

const RESEND_COOLDOWN_SECONDS = 30;
const MIN_PASSWORD_LENGTH = 8;

type Step = 'request' | 'set';

/** 0–4 strength score used only for the meter; the server enforces the real rule (≥ 8 chars). */
export function passwordScore(password: string): number {
  let score = 0;
  if (password.length >= MIN_PASSWORD_LENGTH) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 14) score += 1;
  return score;
}

const METER_COLORS = ['var(--p-bad)', 'var(--p-warn)', 'var(--p-acc)', 'var(--p-ok)'];

function Spinner() {
  return <span className={styles.spinner} aria-hidden="true" />;
}

function StepTabs({ step, onSelect }: { step: Step; onSelect: (step: Step) => void }) {
  const items: Array<{ key: Step; label: string }> = [
    { key: 'request', label: 'Request link' },
    { key: 'set', label: 'Set new password' },
  ];
  return (
    <ol className={styles.steps} aria-label="Reset steps">
      {items.map((item, index) => {
        const active = item.key === step;
        const done = item.key === 'request' && step === 'set';
        const cls = [styles.step, active ? styles.isActive : '', done ? styles.isDone : '']
          .filter(Boolean)
          .join(' ');
        return (
          <li key={item.key}>
            <button
              type="button"
              className={cls}
              onClick={() => onSelect(item.key)}
              aria-current={active ? 'step' : undefined}
            >
              <span className={styles.stepBar} aria-hidden="true" />
              <span className={styles.stepLabel}>
                <span className={styles.stepDot} aria-hidden="true">
                  {done ? '✓' : index + 1}
                </span>
                {item.label}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function RequestStep({ onOpenedLink }: { onOpenedLink: () => void }) {
  const [state, formAction, pending] = useActionState<AuthActionState, FormData>(
    requestPasswordReset,
    {},
  );
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [handledState, setHandledState] = useState(state);

  // Each completed submission returns a new state object; a success switches to
  // the "check your inbox" view and starts the resend cooldown.
  if (state !== handledState) {
    setHandledState(state);
    if (state.success) {
      setSentTo(email.trim());
      setCooldown(RESEND_COOLDOWN_SECONDS);
    }
  }

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  if (sentTo !== null) {
    return (
      <div className={styles.statusCard}>
        <span className={styles.statusIcon} aria-hidden="true">
          ✓
        </span>
        <div role="status" className={styles.intro}>
          <h2 className={styles.statusTitle}>Check your inbox</h2>
          <p className={styles.statusText}>
            {state.success ?? 'If an account exists for that email, a reset link has been sent.'}
          </p>
        </div>
        {sentTo ? (
          <span>
            Sent to <b>{sentTo}</b>
          </span>
        ) : null}
        {state.error ? (
          <p className={styles.errorText} role="alert">
            {state.error}
          </p>
        ) : null}
        <form action={formAction} className={styles.statusActions}>
          <input type="hidden" name="email" value={sentTo} />
          <button type="submit" className={styles.btnOutline} disabled={pending || cooldown > 0}>
            {pending ? 'Working…' : cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend link'}
          </button>
          <button
            type="button"
            className={styles.btnText}
            onClick={() => {
              setSentTo(null);
              setCooldown(0);
            }}
          >
            Use another email
          </button>
          <button type="button" className={styles.btnInk} onClick={onOpenedLink}>
            I opened the link →
          </button>
        </form>
      </div>
    );
  }

  const emailError = state.error === 'Email is required.';
  return (
    <form action={formAction} className={styles.form}>
      <h2 className={styles.formTitle}>Request reset link</h2>
      <label className={styles.field} htmlFor="reset-email">
        Email
        <input
          id="reset-email"
          className={styles.input}
          name="email"
          type="email"
          autoComplete="username"
          placeholder="you@company.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          readOnly={pending}
          required
          aria-invalid={emailError || undefined}
        />
      </label>
      {state.error ? (
        <p className={styles.errorText} role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className={styles.submit} disabled={pending}>
        {pending ? <Spinner /> : null}
        {pending ? 'Working…' : 'Send reset link'}
      </button>
      <span className={styles.helper}>
        The link opens this page at step 2. It expires after a short time; request a new one if it
        does.
      </span>
    </form>
  );
}

function SetPasswordStep() {
  const [state, formAction, pending] = useActionState<AuthActionState, FormData>(
    updatePassword,
    {},
  );
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);

  const score = passwordScore(password);
  const meterColor = METER_COLORS[Math.max(0, score - 1)];
  const lengthOk = password.length >= MIN_PASSWORD_LENGTH;
  const matchOk = confirm.length > 0 && password === confirm;
  const lengthError = state.error?.includes('8 characters') ?? false;
  const matchError = state.error?.includes('match') ?? false;

  const rules = [
    { ok: lengthOk, touched: password.length > 0, label: `At least ${MIN_PASSWORD_LENGTH} characters` },
    { ok: matchOk, touched: confirm.length > 0, label: 'Both passwords match' },
  ];

  return (
    <form action={formAction} className={styles.form}>
      <h2 className={styles.formTitle}>Set new password</h2>
      <div className={styles.field}>
        <label htmlFor="reset-password">New password</label>
        <span className={lengthError ? `${styles.inputWrap} ${styles.isInvalid}` : styles.inputWrap}>
          <input
            id="reset-password"
            className={styles.inputBare}
            name="password"
            type={show ? 'text' : 'password'}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            aria-invalid={lengthError || undefined}
            aria-describedby="reset-rules"
          />
          <button
            type="button"
            className={styles.reveal}
            onClick={() => setShow((value) => !value)}
            aria-pressed={show}
            aria-label={show ? 'Hide passwords' : 'Show passwords'}
          >
            {show ? 'Hide' : 'Show'}
          </button>
        </span>
      </div>
      <div
        className={styles.meter}
        role="meter"
        aria-label="Password strength"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={score}
      >
        {[0, 1, 2, 3].map((index) => (
          <span key={index} style={index < score ? { background: meterColor } : undefined} />
        ))}
      </div>
      <label className={styles.field} htmlFor="reset-confirm">
        Confirm password
        <input
          id="reset-confirm"
          className={styles.input}
          name="confirm"
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          required
          aria-invalid={matchError || undefined}
        />
      </label>
      <ul className={styles.rules} id="reset-rules">
        {rules.map((rule) => (
          <li
            key={rule.label}
            className={[
              styles.rule,
              rule.ok ? styles.isOk : '',
              !rule.ok && rule.touched ? styles.isBad : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <span className={styles.ruleMark} aria-hidden="true">
              {rule.ok ? '✓' : ''}
            </span>
            {rule.label}
            <span className="afx-visually-hidden">{rule.ok ? ' (met)' : ' (not met)'}</span>
          </li>
        ))}
      </ul>
      {state.error ? (
        <p className={styles.errorText} role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className={styles.submit} disabled={pending}>
        {pending ? <Spinner /> : null}
        {pending ? 'Working…' : 'Update password'}
      </button>
    </form>
  );
}

/**
 * Two-step reset: request a link, then set a new password. Users returning from
 * the email link (who now hold a recovery session) start on step 2.
 */
export function ResetPasswordFlow({ initialStep }: { initialStep: Step }) {
  const [step, setStep] = useState<Step>(initialStep);
  return (
    <>
      <StepTabs step={step} onSelect={setStep} />
      {step === 'request' ? <RequestStep onOpenedLink={() => setStep('set')} /> : <SetPasswordStep />}
    </>
  );
}
