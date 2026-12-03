import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { listStaff, roleTitle } from '@/lib/employees/employee-service';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import styles from '../clear-ui.module.css';

export default async function EmployeesPage() {
  let profile;
  try {
    profile = await requirePermission('employees.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') redirect('/login');
    redirect('/login?error=forbidden');
  }

  const [result, locale] = await Promise.all([listStaff(), loadAdminLocale()]);

  return (
    <ClearAdminShell
      brand={locale.brand}
      activeHref="/employees"
      user={{ name: profile.display_name || profile.email || profile.id, detail: roleTitle(profile.role), grants: profile.grants }}
      crumbs={[{ label: 'Partners' }, { label: 'Employees' }]}
    >
      <div className={styles.page}>
        <header className={styles.header}>
          <div className={styles.headerText}>
            <h1 className={styles.title}>Employees</h1>
            <p className={styles.lede}>
              Create an admin or employee with an email and password. They sign in on the same page as everyone else, and an employee only sees the modules you assign.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Link href="/employees/new" className={styles.btnPrimary}>
              + New employee
            </Link>
          </div>
        </header>
        {!result.ok ? (
          <div className={`${styles.banner} ${styles.bannerBad}`} role="alert">
            <b>Could not load employees</b>
            <span>{result.error}</span>
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Company</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {result.value.length === 0 ? (
                  <tr>
                    <td colSpan={5}>No employees yet.</td>
                  </tr>
                ) : (
                  result.value.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <Link href={`/employees/${row.id}`}>{row.display_name}</Link>
                      </td>
                      <td>{row.company_name || '—'}</td>
                      <td>{row.email}</td>
                      <td>{roleTitle(row.role)}</td>
                      <td>{row.is_active ? 'Active' : 'Inactive'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ClearAdminShell>
  );
}
