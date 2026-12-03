import { redirect } from 'next/navigation';
import { requireAdminSession } from '@/lib/auth/session';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { expandStoredGrants, moduleGrantLabel, roleTitle } from '@/lib/employees/employee-service';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import styles from '../clear-ui.module.css';
import { updateOwnAccountAction } from './actions';

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  let profile;
  try {
    profile = await requireAdminSession();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') redirect('/login');
    redirect('/login?error=forbidden');
  }

  const [query, locale] = await Promise.all([searchParams, loadAdminLocale()]);

  return (
    <ClearAdminShell
      brand={locale.brand}
      activeHref="/account"
      user={{ name: profile.display_name || profile.email || profile.id, detail: roleTitle(profile.role), grants: profile.grants }}
      crumbs={[{ label: 'Account' }]}
    >
      <div className={styles.page}>
        <header className={styles.headerText}>
          <h1 className={styles.title}>Your profile</h1>
          <p className={styles.lede}>
            Update your name, company, email, and password. Role is {roleTitle(profile.role).toLowerCase()} and status is {profile.is_active ? 'active' : 'inactive'}. Those are changed from Employees.
          </p>
        </header>
        {query.saved ? (
          <div className={`${styles.banner} ${styles.bannerOk}`} role="status">
            <b>Saved</b>
            <span>Your profile was updated.</span>
          </div>
        ) : null}
        {query.error ? (
          <div className={`${styles.banner} ${styles.bannerBad}`} role="alert">
            <b>Could not save</b>
            <span>{query.error}</span>
          </div>
        ) : null}
        <form action={updateOwnAccountAction} className={styles.card}>
          <div className={styles.grid2}>
            <label className={styles.field} htmlFor="acct-name">
              Name *
              <input id="acct-name" name="display_name" className={styles.input} required defaultValue={profile.display_name ?? ''} />
            </label>
            <label className={styles.field} htmlFor="acct-company">
              Company name *
              <input id="acct-company" name="company_name" className={styles.input} required defaultValue={profile.company_name ?? ''} />
            </label>
            <label className={styles.field} htmlFor="acct-email">
              Email *
              <input id="acct-email" name="email" type="email" className={styles.input} required defaultValue={profile.email ?? ''} />
            </label>
            <label className={styles.field} htmlFor="acct-current">
              Current password
              <input id="acct-current" name="current_password" type="password" autoComplete="current-password" className={styles.input} />
              <span className={styles.fieldHint}>Required only when you change email or password.</span>
            </label>
            <label className={styles.field} htmlFor="acct-new">
              New password
              <input id="acct-new" name="new_password" type="password" autoComplete="new-password" className={styles.input} minLength={8} />
            </label>
            <label className={styles.field} htmlFor="acct-confirm">
              Confirm new password
              <input id="acct-confirm" name="confirm_password" type="password" autoComplete="new-password" className={styles.input} />
            </label>
          </div>
          {profile.role === 'employee' ? (
            <p className={styles.note}>
              Your modules:{' '}
              {expandStoredGrants(profile.grants).length === 0
                ? 'none assigned yet.'
                : expandStoredGrants(profile.grants).map((grant) => moduleGrantLabel(grant)).join(', ')}
            </p>
          ) : null}
          <div className={styles.formFoot}>
            <button type="submit" className={styles.btnPrimary}>
              Save profile
            </button>
          </div>
        </form>
      </div>
    </ClearAdminShell>
  );
}
