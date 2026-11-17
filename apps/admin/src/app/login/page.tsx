import { AuthForm } from '@/components/auth-form';
import { signIn } from '@/app/auth/actions';
import styles from '../auth.module.css';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;

  return (
    <main className={styles.shell}>
      <section className={styles.panel} aria-labelledby="login-title">
        <p className={styles.brand}>AFFLUXA</p>
        <h1 id="login-title">Admin sign in</h1>
        <p className={styles.lede}>
          Secure session access for operators. Affiliates use the mobile portal.
        </p>
        {params.error ? (
          <p className={styles.error} role="alert">
            Authentication is unavailable. Check environment configuration.
          </p>
        ) : null}
        <AuthForm
          action={signIn}
          submitLabel="Sign in"
          hiddenFields={{ next: params.next ?? '/dashboard' }}
          fields={[
            { name: 'email', label: 'Email', type: 'email', autoComplete: 'username' },
            {
              name: 'password',
              label: 'Password',
              type: 'password',
              autoComplete: 'current-password',
            },
          ]}
        />
        <p className={styles.footer}>
          <a href="/reset-password">Forgot password?</a>
        </p>
      </section>
    </main>
  );
}
