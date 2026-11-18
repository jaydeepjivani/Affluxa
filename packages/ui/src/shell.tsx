import type { ReactNode } from 'react';
import { ADMIN_NAV_GROUPS, AFFILIATE_NAV, isNavItemActive } from './nav';
import { Mark } from './primitives';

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

function Brand({ brand, logoUrl, href }: { brand: string; logoUrl?: string | null; href: string }) {
  return (
    <a className="afx-brand" href={href}>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- tenant logo; package has no next/image
        <img src={logoUrl} alt="" width={32} height={32} style={{ objectFit: 'contain' }} />
      ) : (
        <Mark size={32} />
      )}
      <span className="afx-brand-name">{brand}</span>
    </a>
  );
}

/**
 * Admin layout: plum sidebar with grouped navigation, a topbar for page-level
 * actions (sign out, theme, etc.) and the content column.
 * Pass `activeHref` (the current pathname) to highlight the current page.
 */
export function AdminShell({
  brand = 'Affluxa',
  logoUrl,
  activeHref,
  user,
  topbar,
  topbarActions,
  children,
}: {
  brand?: string;
  logoUrl?: string | null;
  activeHref?: string;
  user?: ShellUser;
  /** Left side of the topbar, e.g. a breadcrumb or page context. */
  topbar?: ReactNode;
  /** Right side of the topbar, e.g. the sign-out form. */
  topbarActions?: ReactNode;
  children: ReactNode;
}) {
  const showTopbar = Boolean(topbar || topbarActions);
  return (
    <div className="afx-admin">
      <aside className="afx-sidebar" aria-label="Admin navigation">
        <Brand brand={brand} logoUrl={logoUrl} href="/dashboard" />
        <nav className="afx-sidenav">
          {ADMIN_NAV_GROUPS.map((group) => (
            <div className="afx-sidenav-group" key={group.label}>
              <span className="afx-sidenav-heading">{group.label}</span>
              <ul>
                {group.items.map((item) => {
                  const active = isNavItemActive(item.href, activeHref);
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
            </div>
          ))}
        </nav>
        {user ? (
          <div className="afx-sidebar-foot">
            <span className="afx-avatar" aria-hidden="true">
              {initials(user.name)}
            </span>
            <div>
              <strong>{user.name}</strong>
              {user.detail ? <small>{user.detail}</small> : null}
            </div>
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
