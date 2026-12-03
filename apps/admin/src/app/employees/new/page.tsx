import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { roleTitle, type StaffRole } from '@/lib/employees/employee-service';
import { EmployeeForm } from '@/components/employee-form';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import styles from '../../clear-ui.module.css';
import { createEmployeeAction } from '../actions';

export default async function NewEmployeePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  let profile;
  try {
    profile = await requirePermission('employees.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') redirect('/login');
    redirect('/login?error=forbidden');
  }

  const [params, locale] = await Promise.all([searchParams, loadAdminLocale()]);
  const actorRole: StaffRole = profile.role === 'super_admin' || profile.role === 'admin' ? profile.role : 'employee';

  return (
    <ClearAdminShell
      brand={locale.brand}
      activeHref="/employees"
      user={{ name: profile.display_name || profile.email || profile.id, detail: roleTitle(profile.role), grants: profile.grants }}
      crumbs={[{ label: 'Partners' }, { label: 'Employees', href: '/employees' }, { label: 'New' }]}
    >
      <div className={styles.page}>
        <Link href="/employees" className={styles.back}>
          ← Back to list
        </Link>
        <header className={styles.headerText}>
          <h1 className={styles.title}>New employee</h1>
          <p className={styles.lede}>
            This sets the email and password used on the sign-in page. Admin gets the full console. Employee gets only the modules you check.
          </p>
        </header>
        {params.error ? (
          <div className={`${styles.banner} ${styles.bannerBad}`} role="alert">
            <b>Could not create the account</b>
            <span>{params.error}</span>
          </div>
        ) : null}
        <EmployeeForm action={createEmployeeAction} actorRole={actorRole} submitLabel="Create account" cancelHref="/employees" />
      </div>
    </ClearAdminShell>
  );
}
