import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { expandStoredGrants, getStaff, moduleGrantLabel, roleTitle, type StaffRole } from '@/lib/employees/employee-service';
import { EmployeeForm } from '@/components/employee-form';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import styles from '../../clear-ui.module.css';
import { updateEmployeeAction } from '../actions';

export default async function EmployeeDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  let profile;
  try {
    profile = await requirePermission('employees.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') redirect('/login');
    redirect('/login?error=forbidden');
  }

  const [{ id }, query, locale] = await Promise.all([params, searchParams, loadAdminLocale()]);
  const result = await getStaff(id);
  if (!result.ok && result.status === 404) notFound();

  const actorRole: StaffRole = profile.role === 'super_admin' || profile.role === 'admin' ? profile.role : 'employee';

  return (
    <ClearAdminShell
      brand={locale.brand}
      activeHref="/employees"
      user={{ name: profile.display_name || profile.email || profile.id, detail: roleTitle(profile.role), grants: profile.grants }}
      crumbs={[{ label: 'Partners' }, { label: 'Employees', href: '/employees' }, { label: result.ok ? result.value.display_name : 'Employee' }]}
    >
      <div className={styles.page}>
        <Link href="/employees" className={styles.back}>
          ← Back to list
        </Link>
        <header className={styles.headerText}>
          <h1 className={styles.title}>{result.ok ? result.value.display_name : 'Employee'}</h1>
          <p className={styles.lede}>Update the login, role, status, and the modules this person can open.</p>
        </header>
        {query.saved ? (
          <div className={`${styles.banner} ${styles.bannerOk}`} role="status">
            <b>Saved</b>
            <span>The account was updated. A new password replaces the old one only when you type one.</span>
          </div>
        ) : null}
        {query.error ? (
          <div className={`${styles.banner} ${styles.bannerBad}`} role="alert">
            <b>Could not save</b>
            <span>{query.error}</span>
          </div>
        ) : null}
        {!result.ok && !query.error ? (
          <div className={`${styles.banner} ${styles.bannerBad}`} role="alert">
            <b>Could not load this employee</b>
            <span>{result.error}</span>
          </div>
        ) : null}
        {result.ok ? (
          <>
            {result.value.role === 'employee' ? (
              <p className={styles.note}>
                Assigned modules:{' '}
                {expandStoredGrants(result.value.permissions).length === 0
                  ? 'none yet — they can sign in and open only their profile.'
                  : expandStoredGrants(result.value.permissions).map((grant) => moduleGrantLabel(grant)).join(', ')}
              </p>
            ) : null}
            <EmployeeForm
              key={`${result.value.id}-${result.value.role}-${result.value.permissions.join(',')}`}
              action={updateEmployeeAction}
              employee={result.value}
              actorRole={actorRole}
              submitLabel="Save changes"
              cancelHref="/employees"
            />
          </>
        ) : null}
      </div>
    </ClearAdminShell>
  );
}
