import Link from 'next/link';
import type { ReactNode } from 'react';
import { NavIcon, SafeLogo, type NavIconName } from '@affluxa/ui';
import { signOut } from '@/app/auth/actions';
import styles from '@/app/portal/portal-shell.module.css';
import { ClearTheme, ClearThemeToggle } from './clear-theme';

type PortalNavItem = { href: string; label: string; icon: NavIconName };

export const PORTAL_NAV: readonly PortalNavItem[] = [
  { href: '/portal/dashboard', label: 'Dashboard', icon: 'overview' },
  { href: '/portal/links', label: 'Links', icon: 'link' },
  { href: '/portal/postbacks', label: 'Postbacks', icon: 'postbacks' },
  { href: '/portal/invoices', label: 'Invoices', icon: 'invoice' },
  { href: '/portal/notifications', label: 'Notifications', icon: 'bell' },
  { href: '/portal/profile', label: 'Profile', icon: 'user' },
];

export const PORTAL_SECONDARY: readonly PortalNavItem[] = [
  { href: '/portal/settings', label: 'Settings', icon: 'settings' },
  { href: '/portal/help', label: 'Help & Guides', icon: 'help' },
];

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
 * Affiliate portal layout ("Clear+" tokens), in the same style as the admin console's focused
 * sidebar: line icons, company card, Settings + Help and the signed-in user in a small footer.
 * Phones get a bottom tab bar whose "More" tab opens a sheet with every page. No lead pages
 * exist in the portal.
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
  const current = (href: string) => (isActive(href) ? 'page' : undefined);
  const onTab = MOBILE_TABS.some(isActive);
  const signOutButton = (
    <form action={signOut}>
      <button type="submit" className={styles.signOut} title="Sign out">
        <NavIcon name="signOut" />
        <span className={styles.signOutLabel}>Sign out</span>
      </button>
    </form>
  );
  return (
    <ClearTheme className={styles.shell}>
      <div className={styles.layout}>
        <aside className={styles.sidebar} aria-label="Partner navigation">
          <Link href="/portal/dashboard" className={styles.brand}>
            <SafeLogo width={28} height={28} fallback={<span className={styles.mark} aria-hidden="true" />} />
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
              <Link key={item.href} href={item.href} className={styles.navItem} aria-current={current(item.href)}>
                <NavIcon name={item.icon} />
                {item.label}
              </Link>
            ))}
          </nav>
          <div className={styles.foot}>
            <nav className={styles.nav} aria-label="Account">
              {PORTAL_SECONDARY.map((item) => (
                <Link key={item.href} href={item.href} className={styles.navItem} aria-current={current(item.href)}>
                  <NavIcon name={item.icon} />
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
                <small>Partner</small>
              </span>
              {signOutButton}
            </div>
          </div>
        </aside>

        <div className={styles.main}>
          <header className={styles.topbar}>
            <span className={styles.greeting}>{greeting ?? company.name}</span>
            <span className={styles.topActions}>
              <ClearThemeToggle />
            </span>
          </header>
          <main className={styles.content}>{children}</main>
        </div>

        <nav className={styles.tabbar} aria-label="Partner navigation (mobile)">
          {PORTAL_NAV.filter((item) => MOBILE_TABS.includes(item.href)).map((item) => (
            <Link key={item.href} href={item.href} className={styles.tab} aria-current={current(item.href)}>
              <NavIcon name={item.icon} />
              {item.label}
            </Link>
          ))}
          {/* Keyed by page so the sheet closes after navigating. */}
          <details className={styles.more} key={activeHref}>
            <summary className={styles.tab} data-current={onTab ? undefined : 'true'}>
              <NavIcon name="more" />
              More
            </summary>
            <div className={styles.sheet} role="dialog" aria-label="All pages">
              <div className={styles.sheetCompany}>
                <b>{company.name}</b>
                {company.detail ? <small>{company.detail}</small> : null}
              </div>
              <div className={styles.sheetLinks}>
                {[...PORTAL_NAV, ...PORTAL_SECONDARY].map((item) => (
                  <Link key={item.href} href={item.href} aria-current={current(item.href)}>
                    <NavIcon name={item.icon} />
                    {item.label}
                  </Link>
                ))}
              </div>
              <div className={styles.sheetFoot}>
                <span className={styles.userText}>
                  <b>{user.name}</b>
                  <small>Partner</small>
                </span>
                {signOutButton}
              </div>
            </div>
          </details>
        </nav>
      </div>
    </ClearTheme>
  );
}
