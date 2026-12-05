import { AuthLayout, getAuthPageLogo, getAuthPageSettings } from '@/components/auth-layout';
import { resolveRequestHostBrand } from '@/lib/system/host-brands';
import { LoginForm } from '@/components/login-form';
import styles from '../auth.module.css';

/** ?error= values set by other routes → the alert shown above the form. */
function loginErrorMessage(error: string | undefined, product: string): { title: string; detail: string } | null {
  if (!error) return null;
  if (error === 'forbidden') {
    return {
      title: 'Access not allowed.',
      detail: `Your account doesn’t have access to that area. Sign in with the right account, or contact your ${product} admin.`,
    };
  }
  if (error === 'inactive') {
    return {
      title: 'Account inactive.',
      detail: `Your account or company is inactive or suspended. Contact your ${product} account manager to reactivate it.`,
    };
  }
  if (error === 'profile_required') {
    return {
      title: 'Account not linked to a company.',
      detail: `Your partner account isn’t connected to an affiliate company yet. Ask your ${product} account manager to finish the setup.`,
    };
  }
  return {
    title: 'Authentication is unavailable.',
    detail: 'Check environment configuration.',
  };
}

const PLATFORM_AREAS = [
  { label: 'Admins', value: 'Affiliates · Campaigns · Leads · Finance' },
  { label: 'Partners', value: 'Performance · Links · Postbacks · Invoices' },
  { label: 'Privacy', value: 'Partners see aggregates, never lead details' },
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const [settings, logoUrl, hostBrand] = await Promise.all([
    getAuthPageSettings(),
    getAuthPageLogo(),
    resolveRequestHostBrand().catch(() => null),
  ]);
  const product = hostBrand?.system_name ?? 'Affluxa';
  const alert = loginErrorMessage(params.error, product);

  return (
    <AuthLayout
      settings={settings}
      logoUrl={logoUrl}
      labelledBy="login-title"
      narrow
      heroNote={settings.maintenance_mode ? 'Maintenance mode is on' : 'Admin console · Partner portal'}
      aside={
        <>
          <span className={styles.asidePill}>{hostBrand?.description ?? 'Affiliate performance & lead distribution'}</span>
          <div className={styles.asideBody}>
            <h2 className={styles.asideHeadline}>{settings.tagline || settings.system_name}</h2>
            <p className={styles.asideText}>
              One sign-in for the admin console and the partner portal. You&apos;re taken to the right place for
              your account.
            </p>
          </div>
          <div className={styles.asideCard}>
            <span className={styles.asideCardLabel}>Who signs in here</span>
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
          Sign in
        </h1>
        <p className={styles.lede}>
          For {product} admins, employees, and partners. Sign in with your email and password. Admins and employees open the console. Partners open their portal.
        </p>
      </div>
      {settings.maintenance_mode ? (
        <div className={`${styles.notice} ${styles['notice--warn']}`} role="status">
          <b>Maintenance mode is on</b>
          <span>Sign-in still works. Some changes may be unavailable until maintenance ends.</span>
        </div>
      ) : null}
      {alert ? (
        <div className={`${styles.notice} ${styles['notice--bad']}`} role="alert">
          <b>{alert.title}</b>
          <span>{alert.detail}</span>
        </div>
      ) : null}
      <LoginForm next={params.next ?? ''} product={product} />
    </AuthLayout>
  );
}
