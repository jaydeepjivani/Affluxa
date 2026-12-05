import { AuthLayout, getAuthPageLogo, getAuthPageSettings } from '@/components/auth-layout';
import { ResetPasswordFlow } from '@/components/reset-password-flow';
import { createClient } from '@/lib/supabase/server';
import styles from '../auth.module.css';

const HOW_IT_WORKS = [
  {
    title: 'Request a link',
    detail: 'Enter the email you sign in with. We send a one-time reset link.',
  },
  {
    title: 'Open it on this device',
    detail: 'The link brings you back here to choose a new password.',
  },
  {
    title: 'Back to work',
    detail: 'You’re signed in and sent to your console or partner portal.',
  },
];

/** The email link signs the user in via /auth/callback; with a session, start on step 2. */
async function hasRecoverySession(): Promise<boolean> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return Boolean(user);
  } catch {
    return false;
  }
}

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string }>;
}) {
  const params = await searchParams;
  const [settings, logoUrl, signedIn] = await Promise.all([
    getAuthPageSettings(),
    getAuthPageLogo(),
    hasRecoverySession(),
  ]);
  const initialStep = params.step === 'set' || signedIn ? 'set' : 'request';

  return (
    <AuthLayout
      settings={settings}
      logoUrl={logoUrl}
      labelledBy="reset-title"
      footerNote="Need help?"
      aside={
        <>
          <span className={styles.asidePill}>Account recovery</span>
          <div className={styles.asideBody}>
            <h2 className={`${styles.asideHeadline} ${styles['asideHeadline--sm']}`}>
              Two steps back into your account.
            </h2>
            <ol className={styles.howList}>
              {HOW_IT_WORKS.map((item, index) => (
                <li className={styles.howItem} key={item.title}>
                  <span className={styles.howNum} aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className={styles.howText}>
                    <b>{item.title}</b>
                    <span>{item.detail}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <span className={styles.asideNote}>
            For security we never confirm whether an email is registered.
          </span>
        </>
      }
    >
      <a className={styles.backLink} href="/login">
        ← Back to sign in
      </a>
      <div className={styles.intro}>
        <h1 id="reset-title" className={styles.title}>
          Reset password
        </h1>
        <p className={styles.lede}>
          Request a reset email, then set a new password after opening the link.
        </p>
      </div>
      <ResetPasswordFlow initialStep={initialStep} />
    </AuthLayout>
  );
}
