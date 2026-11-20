import Link from 'next/link';
import type { ReactNode } from 'react';
import { signOut } from '@/app/auth/actions';
import styles from '@/app/portal/portal-shell.module.css';
import { ClearTheme, ClearThemeToggle } from './clear-theme';

export const PORTAL_NAV = [
  { href: '/portal/dashboard', label: 'Dashboard', icon: '◧' },
  { href: '/portal/links', label: 'Links', icon: '⛓' },
  { href: '/portal/postbacks', label: 'Postbacks', icon: '⇄' },
  { href: '/portal/invoices', label: 'Invoices', icon: '▤' },
  { href: '/portal/notifications', label: 'Notifications', icon: '◔' },
  { href: '/portal/profile', label: 'Profile', icon: '◉' },
] as const;

export const PORTAL_SECONDARY = [
  { href: '/portal/settings', label: 'Settings', icon: '⚙' },
  { href: '/portal/help', label: 'Help', icon: '?' },
] as const;

/** Bottom tabs on phones (the rest is in the "More" menu). */
const MOBILE_TABS = ['/portal/dashboard', '/portal/links', '/portal/postbacks', '/portal/invoices'];

function initials(name: string): string {
  return (
    name
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'P'
  );
}

/**
 * Affiliate portal layout ("Clear+" tokens): sidebar with company + navigation on desktop,
 * bottom tabs + a More menu on phones. No lead pages exist in the portal.
 */
export function PortalShell({
  activeHref,
  user,
  company,
  brand,
  greeting,
  children,
}: {
  activeHref: string;
  user: { name: string; email?: string | null };
  company: { name: string; detail?: string };
  brand?: string;
  /** Topbar text, e.g. "Good morning, Sam". */
  greeting?: string;
  children: ReactNode;
}) {
  const isActive = (href: string) => activeHref === href || activeHref.startsWith(`${href}/`);
  const all = [...PORTAL_NAV, ...PORTAL_SECONDARY];
  return (
    <ClearTheme className={styles.shell}>
      <div className={styles.layout}>
        <aside className={styles.sidebar} aria-label="Partner navigation">
          <Link href="/portal/dashboard" className={styles.brand}>
            <span className={styles.mark} aria-hidden="true" />
            <span>
              <b>{(brand || 'Affluxa').toUpperCase()}</b>
              <small>PARTNER</small>
            </span>
          </Link>
          <div className={styles.company}>
            <b>{company.name}</b>
            {company.detail ? <small>{company.detail}</small> : null}
          </div>
          <nav className={styles.nav}>
            {PORTAL_NAV.map((item) => (
              <Link key={item.href} href={item.href} className={styles.navItem} aria-current={isActive(item.href) ? 'page' : undefined}>
                <span aria-hidden="true" className={styles.icon}>
                  {item.icon}
                </span>
                {item.label}
              </Link>
            ))}
          </nav>
          <nav className={`${styles.nav} ${styles.navSecondary}`} aria-label="Account">
            {PORTAL_SECONDARY.map((item) => (
              <Link key={item.href} href={item.href} className={styles.navItem} aria-current={isActive(item.href) ? 'page' : undefined}>
                <span aria-hidden="true" className={styles.icon}>
                  {item.icon}
                </span>
                {item.label}
              </Link>
            ))}
          </nav>
          <div className={styles.user}>
            <span className={styles.avatar} aria-hidden="true">
              {initials(user.name)}
            </span>
            <span className={styles.userText}>
              <b>{user.name}</b>
              <small>affiliate</small>
            </span>
            <form action={signOut}>
              <button type="submit" className={styles.signOut}>
                Sign out
              </button>
            </form>
          </div>
        </aside>

        <div className={styles.main}>
          <header className={styles.topbar}>
            <span className={styles.greeting}>{greeting ?? company.name}</span>
            <span className={styles.topActions}>
              <ClearThemeToggle />
              <details className={styles.more}>
                <summary>More</summary>
                <div className={styles.moreMenu}>
                  {all
                    .filter((item) => !MOBILE_TABS.includes(item.href))
                    .map((item) => (
                      <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? 'page' : undefined}>
                        {item.label}
                      </Link>
                    ))}
                  <form action={signOut}>
                    <button type="submit">Sign out</button>
                  </form>
                </div>
              </details>
            </span>
          </header>
          <main className={styles.content}>{children}</main>
        </div>

        <nav className={styles.tabbar} aria-label="Partner navigation (mobile)">
          {PORTAL_NAV.filter((item) => MOBILE_TABS.includes(item.href)).map((item) => (
            <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? 'page' : undefined}>
              <span aria-hidden="true">{item.icon}</span>
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </ClearTheme>
  );
}
