import type { ReactNode } from 'react';
import {
  ADMIN_MOBILE_TABS,
  ADMIN_NAV_GROUPS,
  AFFILIATE_NAV,
  NAV_ICONS,
  activeNavHref,
  isNavItemActive,
  type NavGroup,
  type NavIconName,
} from './nav';
import { Mark } from './primitives';
import { SafeLogo } from './safe-logo';

export type ShellUser = {
  name: string;
  /** Secondary line, e.g. the role or email. */
  detail?: string;
};

function initials(name: string): string {
  const parts = name.trim().split(/[\s@._-]+/).filter(Boolean);
  const letters = (parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[1]?.[0] ?? '') : '');
  return (letters || '?').toUpperCase();
}

function Brand({
  brand,
  logoUrl,
  autoHostLogo,
  href,
}: {
  brand: string;
  logoUrl?: string | null;
  autoHostLogo?: boolean;
  href: string;
}) {
  return (
    <a className="afx-brand" href={href}>
      {autoHostLogo ? (
        <SafeLogo width={32} height={32} fallback={<Mark size={32} />} />
      ) : logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- tenant logo; package has no next/image
        <img src={logoUrl} alt="" width={32} height={32} style={{ objectFit: 'contain' }} />
      ) : (
        <Mark size={32} />
      )}
      <span className="afx-brand-name">{brand}</span>
    </a>
  );
}

export function NavIcon({ name, className = 'afx-nav-icon' }: { name: NavIconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      <path d={NAV_ICONS[name]} />
    </svg>
  );
}

/**
 * Admin layout ("focused sidebar"): seven groups with line icons where only the group holding
 * the current page starts open (one open at a time), Help + the signed-in user in a small
 * footer, and on phones/tablets a bottom tab bar with a "More" sheet listing every page.
 * Pass `activeHref` (the current pathname) to highlight the current page.
 */
export function AdminShell({
  brand = 'Affluxa',
  logoUrl,
  autoHostLogo,
  activeHref,
  user,
  navGroups,
  accountHref,
  topbar,
  topbarActions,
  accountAction,
  helpHref,
  children,
}: {
  brand?: string;
  logoUrl?: string | null;
  /** Probe this domain's uploaded navigation logo and fall back to the mark. */
  autoHostLogo?: boolean;
  activeHref?: string;
  user?: ShellUser;
  /** When set, replaces the full admin menu (used to hide screens the person cannot open). */
  navGroups?: readonly NavGroup[];
  /** Makes the signed-in name a link, e.g. My profile. */
  accountHref?: string;
  /** Left side of the topbar, e.g. a breadcrumb or page context. */
  topbar?: ReactNode;
  /** Right side of the topbar, e.g. the theme toggle. */
  topbarActions?: ReactNode;
  /** Shown beside the user in the sidebar footer and in the phone "More" sheet, e.g. a sign-out form. */
  accountAction?: ReactNode;
  /** Help & Guides link in the footer, when the app has one. */
  helpHref?: string;
  children: ReactNode;
}) {
  const showTopbar = Boolean(topbar || topbarActions);
  const groups = navGroups ?? ADMIN_NAV_GROUPS;
  const visibleHrefs = new Set(groups.flatMap((group) => group.items.map((item) => item.href)));
  const currentHref = activeNavHref([...visibleHrefs], activeHref);
  const tabs = ADMIN_MOBILE_TABS.filter((tab) => visibleHrefs.has(tab.href));
  const openGroup = groups.find((group) => group.items.some((item) => item.href === currentHref)) ?? null;
  const helpActive = helpHref ? isNavItemActive(helpHref, activeHref) : false;
  const onTab = tabs.some((tab) => tab.href === currentHref);
  const homeHref = visibleHrefs.has('/dashboard') ? '/dashboard' : (accountHref ?? '/account');
  return (
    <div className="afx-admin">
      <aside className="afx-sidebar" aria-label="Admin navigation">
        <Brand brand={brand} logoUrl={logoUrl} autoHostLogo={autoHostLogo} href={homeHref} />
        <nav className="afx-sidenav">
          {groups.map((group) => {
            const current = openGroup?.id === group.id;
            return (
              <details className="afx-sidenav-group" name="afx-admin-nav" open={current} key={group.id}>
                <summary className={current ? 'afx-sidenav-heading is-current' : 'afx-sidenav-heading'}>
                  <NavIcon name={group.id} />
                  <span className="afx-sidenav-label">{group.label}</span>
                  <NavIcon name="chevron" className="afx-sidenav-chevron" />
                </summary>
                <ul>
                  {group.items.map((item) => {
                    const active = item.href === currentHref;
                    return (
                      <li key={item.href}>
                        <a
                          href={item.href}
                          className={active ? 'afx-sidenav-link is-active' : 'afx-sidenav-link'}
                          aria-current={active ? 'page' : undefined}
                        >
                          {item.label}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </details>
            );
          })}
        </nav>
        {user || helpHref ? (
          <div className="afx-sidebar-foot">
            {helpHref ? (
              <a
                href={helpHref}
                className={helpActive ? 'afx-sidenav-help is-active' : 'afx-sidenav-help'}
                aria-current={helpActive ? 'page' : undefined}
              >
                <NavIcon name="help" />
                Help &amp; Guides
              </a>
            ) : null}
            {user ? (
              <div className="afx-sidebar-user">
                <span className="afx-avatar" aria-hidden="true">
                  {initials(user.name)}
                </span>
                <div>
                  {accountHref ? (
                    <a href={accountHref}><strong>{user.name}</strong></a>
                  ) : (
                    <strong>{user.name}</strong>
                  )}
                  {user.detail ? <small>{user.detail}</small> : null}
                </div>
                {accountAction ? <span className="afx-sidebar-account">{accountAction}</span> : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </aside>
      <div className="afx-admin-main">
        {showTopbar ? (
          <div className="afx-topbar">
            <div className="afx-topbar-title">{topbar}</div>
            {topbarActions ? <div className="afx-topbar-actions">{topbarActions}</div> : null}
          </div>
        ) : null}
        <main className="afx-content">{children}</main>
      </div>
      <nav className="afx-tabbar" aria-label="Admin navigation (mobile)">
        {tabs.map((tab) => {
          const active = tab.href === currentHref;
          return (
            <a key={tab.href} href={tab.href} className="afx-tabbar-link" aria-current={active ? 'page' : undefined}>
              <NavIcon name={tab.icon} />
              {tab.label}
            </a>
          );
        })}
        <details className="afx-more" key={activeHref ?? ''}>
          <summary className={onTab ? 'afx-tabbar-link' : 'afx-tabbar-link is-current'}>
            <NavIcon name="more" />
            More
          </summary>
          <div className="afx-more-sheet" role="dialog" aria-label="All pages">
            <b className="afx-more-title">All pages</b>
            <div className="afx-more-groups">
              {groups.map((group) => (
                <div key={group.id} className="afx-more-group">
                  <span className="afx-more-heading">
                    <NavIcon name={group.id} />
                    {group.label}
                  </span>
                  {group.items.map((item) => {
                    const active = item.href === currentHref;
                    return (
                      <a key={item.href} href={item.href} aria-current={active ? 'page' : undefined}>
                        {item.label}
                      </a>
                    );
                  })}
                </div>
              ))}
            </div>
            {user || helpHref || accountAction ? (
              <div className="afx-more-foot">
                {user ? (
                  <span className="afx-more-user">
                    <b>{user.name}</b>
                    {user.detail ? <small> · {user.detail}</small> : null}
                  </span>
                ) : null}
                {helpHref ? <a href={helpHref}>Help</a> : null}
                {accountAction}
              </div>
            ) : null}
          </div>
        </details>
      </nav>
    </div>
  );
}

/** Web/reference shell mirroring the Expo affiliate navigation contract. */
export function AffiliateShell({
  brand = 'Affluxa',
  logoUrl,
  activeHref,
  children,
}: {
  brand?: string;
  logoUrl?: string | null;
  activeHref?: string;
  children: ReactNode;
}) {
  return (
    <div className="afx-aff">
      <header className="afx-aff-top">
        <Brand brand={brand} logoUrl={logoUrl} href="/dashboard" />
        <nav aria-label="Affiliate navigation" className="afx-tabs">
          {AFFILIATE_NAV.map((item) => {
            const active = isNavItemActive(item.href, activeHref);
            return (
              <a
                key={item.href}
                href={item.href}
                className={active ? 'afx-tab is-active' : 'afx-tab'}
                aria-current={active ? 'page' : undefined}
              >
                {item.label}
              </a>
            );
          })}
        </nav>
      </header>
      <main className="afx-aff-content">{children}</main>
    </div>
  );
}
