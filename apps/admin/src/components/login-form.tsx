'use client';

import { useActionState, useState, type KeyboardEvent } from 'react';
import { signIn, type AuthActionState } from '@/app/auth/actions';
import styles from '@/app/auth.module.css';

/** Server action messages → short title + guidance shown in the alert. */
const ERROR_HINTS: Record<string, string> = {
  'Email and password are required.': 'Enter both fields to continue.',
  'Invalid email or password.': 'Check your details and try again.',
  'This email is used by more than one company. Choose the company.': 'Pick the company this sign-in is for, then try again.',
  'Choose a company for this email.': 'Pick the company this sign-in is for, then try again.',
};

/** The page the user asked for (if any); signIn honours it only inside the user's own area. */
export function resolveNextPath(next: string): string | null {
  return next.startsWith('/') && !next.startsWith('//') ? next : null;
}

export function LoginForm({ next, product = 'Affluxa' }: { next: string; product?: string }) {
  const [state, formAction, pending] = useActionState<AuthActionState, FormData>(signIn, {});
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  // Controlled so the email survives React's form reset after a failed attempt.
  const [email, setEmail] = useState('');
  const invalid = Boolean(state.error);

  function trackCaps(event: KeyboardEvent<HTMLInputElement>) {
    setCapsLock(event.getModifierState?.('CapsLock') ?? false);
  }

  return (
    <form action={formAction} className={styles.form}>
      {state.error ? (
        <div className={`${styles.notice} ${styles['notice--bad']}`} role="alert">
          <b>{state.error}</b>
          {ERROR_HINTS[state.error] ? <span>{ERROR_HINTS[state.error]}</span> : null}
        </div>
      ) : null}

      <input type="hidden" name="next" value={next} />

      <label className={styles.field} htmlFor="login-email">
        Email
        <input
          id="login-email"
          className={styles.input}
          name="email"
          type="email"
          autoComplete="username"
          placeholder="you@company.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          aria-invalid={invalid || undefined}
        />
      </label>

      {state.companies && state.companies.length > 0 ? (
        <label className={styles.field} htmlFor="login-company">
          Company
          <select id="login-company" className={styles.input} name="company" required defaultValue="">
            <option value="" disabled>
              Choose company
            </option>
            {state.companies.map((company) => (
              <option key={company.id} value={company.id}>
                {company.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <div className={styles.field}>
        <span className={styles.fieldHead}>
          <label htmlFor="login-password">Password</label>
        </span>
        <span className={invalid ? `${styles.inputWrap} ${styles.isInvalid}` : styles.inputWrap}>
          <input
            id="login-password"
            className={styles.inputBare}
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="••••••••"
            required
            aria-invalid={invalid || undefined}
            aria-describedby={capsLock ? 'login-caps' : undefined}
            onKeyUp={trackCaps}
            onKeyDown={trackCaps}
          />
          <button
            type="button"
            className={styles.reveal}
            onClick={() => setShowPassword((value) => !value)}
            aria-controls="login-password"
            aria-pressed={showPassword}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </span>
        <span className={styles.helper}>Forgot your password? Contact an admin or super admin.</span>
        {capsLock ? (
          <span id="login-caps" className={styles.hint} role="status">
            Caps Lock is on
          </span>
        ) : null}
      </div>

      <button type="submit" className={styles.submit} disabled={pending}>
        {pending ? <span className={styles.spinner} aria-hidden="true" /> : null}
        {pending ? 'Working…' : 'Sign in'}
      </button>

      <span className={`${styles.helper} ${styles['helper--center']}`}>
        {resolveNextPath(next) ? (
          <>
            After sign in you&apos;ll return to <span className={styles.mono}>{resolveNextPath(next)}</span> if your account can open it.
          </>
        ) : (
          <>Admins go to the console, partners to their portal. No account yet? Ask your {product} contact for an invite.</>
        )}
      </span>
    </form>
  );
}
