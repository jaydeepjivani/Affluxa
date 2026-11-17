import { AuthForm } from '@/components/auth-form';
import { requestPasswordReset, updatePassword } from '@/app/auth/actions';
import styles from '../auth.module.css';

export default function ResetPasswordPage() {
  return (
    <main className={styles.shell}>
      <section className={styles.panel} aria-labelledby="reset-title">
        <p className={styles.brand}>AFFLUXA</p>
        <h1 id="reset-title">Reset password</h1>
        <p className={styles.lede}>
          Request a reset email, then set a new password after opening the link.
        </p>
        <h2 className={styles.subhead}>Request reset link</h2>
        <AuthForm
          action={requestPasswordReset}
          submitLabel="Send reset link"
          fields={[
            { name: 'email', label: 'Email', type: 'email', autoComplete: 'username' },
          ]}
        />
        <h2 className={styles.subhead}>Set new password</h2>
        <AuthForm
          action={updatePassword}
          submitLabel="Update password"
          fields={[
            {
              name: 'password',
              label: 'New password',
              type: 'password',
              autoComplete: 'new-password',
            },
            {
              name: 'confirm',
              label: 'Confirm password',
              type: 'password',
              autoComplete: 'new-password',
            },
          ]}
        />
        <p className={styles.footer}>
          <a href="/login">Back to sign in</a>
        </p>
      </section>
    </main>
  );
}
