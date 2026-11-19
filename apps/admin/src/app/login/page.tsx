import { AuthLayout, getAuthPageSettings } from '@/components/auth-layout';
import { LoginForm } from '@/components/login-form';
import styles from '../auth.module.css';

/** ?error= values set by other routes → the alert shown above the form. */
function loginErrorMessage(error: string | undefined): { title: string; detail: string } | null {
  if (!error) return null;
  if (error === 'forbidden') {
    return {
      title: 'Access not allowed.',
      detail: 'Your account is inactive or doesn’t have the admin role. Contact a super admin.',
    };
  }
  return {
    title: 'Authentication is unavailable.',
    detail: 'Check environment configuration.',
  };
}

const PLATFORM_AREAS = [
  { label: 'Network', value: 'Affiliates · Campaigns' },
  { label: 'Traffic', value: 'Leads · Rotators · Postbacks' },
  { label: 'Finance', value: 'Invoices · Payments' },
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const settings = await getAuthPageSettings();
  const alert = loginErrorMessage(params.error);

  return (
    <AuthLayout
      settings={settings}
      labelledBy="login-title"
      narrow
      heroNote={settings.maintenance_mode ? 'Maintenance mode is on' : 'Admin console'}
      aside={
        <>
          <span className={styles.asidePill}>Affiliate performance &amp; lead distribution</span>
          <div className={styles.asideBody}>
            <h2 className={styles.asideHeadline}>{settings.tagline || settings.system_name}</h2>
            <p className={styles.asideText}>
              One place to run affiliates, campaigns, rotators, WhatsApp alerts and payouts — synced
              with the CI4 lead exchange.
            </p>
          </div>
          <div className={styles.asideCard}>
            <span className={styles.asideCardLabel}>Inside the console</span>
            {PLATFORM_AREAS.map((area) => (
              <div className={styles.asideRow} key={area.label}>
                <span>{area.label}</span>
                <b>{area.value}</b>
              </div>
            ))}
          </div>
        </>
      }
    >
      <div className={styles.intro}>
        <h1 id="login-title" className={styles.title}>
          Admin sign in
        </h1>
        <p className={styles.lede}>
          Secure session access for operators. Affiliates use the mobile portal.
        </p>
      </div>
      {settings.maintenance_mode ? (
        <div className={`${styles.notice} ${styles['notice--warn']}`} role="status">
          <b>Maintenance mode is on</b>
          <span>Admins can still sign in. Affiliates see the maintenance notice.</span>
        </div>
      ) : null}
      {alert ? (
        <div className={`${styles.notice} ${styles['notice--bad']}`} role="alert">
          <b>{alert.title}</b>
          <span>{alert.detail}</span>
        </div>
      ) : null}
      <LoginForm next={params.next ?? '/dashboard'} />
    </AuthLayout>
  );
}
