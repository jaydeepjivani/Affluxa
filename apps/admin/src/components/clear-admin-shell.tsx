import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { AdminShell, NavIcon } from '@affluxa/ui';
import { signOut } from '@/app/auth/actions';
import { filterAdminNav } from '@/lib/auth/nav-access';
import { currentRequestPermissions } from '@/lib/auth/session';
import styles from '@/app/clear-shell.module.css';
import { ClearTheme, ClearThemeToggle } from './clear-theme';

export type Crumb = { label: string; href?: string };

/**
 * AdminShell in the "Clear+" style: scoped tokens, light/dark toggle and a
 * breadcrumb topbar. Navigation (focused sidebar, phone tab bar + "More"
 * sheet), grouping and responsiveness come from the shared AdminShell; sign
 * out sits beside the user in the sidebar footer and in the "More" sheet.
 */
export function ClearAdminShell({
  activeHref,
  user,
  brand,
  crumbs,
  children,
}: {
  activeHref: string;
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand?: string;
  crumbs: Crumb[];
  children: ReactNode;
}) {
  const permissions = user.grants ?? currentRequestPermissions();
  return (
    <ClearTheme className={styles.shell}>
      <AdminShell
        brand={brand || 'Affluxa'}
        autoHostLogo
        activeHref={activeHref}
        user={user}
        navGroups={permissions ? filterAdminNav(permissions) : undefined}
        accountHref="/account"
        topbar={
          <nav aria-label="Breadcrumb" className={styles.topbarCrumb}>
            {crumbs.map((crumb, index) => {
              const last = index === crumbs.length - 1;
              return (
                <Fragment key={`${crumb.label}-${index}`}>
                  {index > 0 ? <span aria-hidden="true">/</span> : null}
                  {last ? (
                    <b aria-current="page">{crumb.label}</b>
                  ) : crumb.href ? (
                    <Link href={crumb.href}>{crumb.label}</Link>
                  ) : (
                    crumb.label
                  )}
                </Fragment>
              );
            })}
          </nav>
        }
        topbarActions={<ClearThemeToggle />}
        accountAction={
          <form action={signOut}>
            <button type="submit" className={styles.signOutIcon} title="Sign out">
              <NavIcon name="signOut" />
              <span className={styles.signOutLabel}>Sign out</span>
            </button>
          </form>
        }
      >
        {children}
      </AdminShell>
    </ClearTheme>
  );
}
