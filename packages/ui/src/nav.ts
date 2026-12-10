export const ADMIN_NAV = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/help', label: 'Help & Guides' },
  { href: '/affiliates', label: 'Affiliates' },
  { href: '/employees', label: 'Employees' },
  { href: '/campaigns', label: 'Campaigns' },
  { href: '/assignments', label: 'Assignments' },
  { href: '/landing-pages', label: 'Landing Pages' },
  { href: '/campaign-parameters', label: 'Campaign Parameters' },
  { href: '/leads', label: 'Leads' },
  { href: '/rotators', label: 'Link Rotators' },
  { href: '/tracking-links', label: 'Tracking Links' },
  { href: '/tracking-links/test', label: 'Test partner link' },
  { href: '/tracking-domains', label: 'Tracking Domains' },
  { href: '/postbacks', label: 'Postbacks' },
  { href: '/whatsapp', label: 'WhatsApp Notifications' },
  { href: '/notification-logs', label: 'Notification Logs' },
  { href: '/invoices', label: 'Invoices' },
  { href: '/payments', label: 'Payments' },
  { href: '/reports', label: 'Reports' },
  { href: '/integrations', label: 'Integrations' },
  { href: '/platform-links', label: 'Platform Links' },
  { href: '/system', label: 'System Configuration' },
  { href: '/audit-logs', label: 'Audit Logs' },
] as const;

export type NavItem = { href: string; label: string };
export type NavGroup = { id: NavIconName; label: string; items: readonly NavItem[] };

/** 24×24 line-icon paths (stroke, no fill) for the navigation. */
export const NAV_ICONS = {
  overview: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  partners: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7.5M22 21v-1a6 6 0 0 0-4-5.6',
  campaigns: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  traffic: 'M4 7h14M14 3l4 4-4 4M20 17H6M10 13l-4 4 4 4',
  messaging: 'M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z',
  finance: 'M3 7a2 2 0 0 1 2-2h13v4M3 7v10a2 2 0 0 0 2 2h16V9H5a2 2 0 0 1-2-2zM17 14h.01',
  platform: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5h.01',
  signOut: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11',
  home: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
  leads: 'M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  postbacks: 'M4 7h14M14 3l4 4-4 4M20 17H6M10 13l-4 4 4 4',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  invoice: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-1a7 7 0 0 1 16 0v1',
  settings: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
  more: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  chevron: 'M9 6l6 6-6 6',
} as const;

export type NavIconName = keyof typeof NAV_ICONS;

function pick(...hrefs: string[]): NavItem[] {
  return hrefs.map((href) => {
    const item = ADMIN_NAV.find((entry) => entry.href === href);
    if (!item) throw new Error(`Unknown admin nav href: ${href}`);
    return item;
  });
}

/** ADMIN_NAV grouped for the sidebar. Every ADMIN_NAV item appears exactly once. */
export const ADMIN_NAV_GROUPS: readonly NavGroup[] = [
  { id: 'overview', label: 'Overview', items: pick('/dashboard', '/reports') },
  { id: 'partners', label: 'Partners', items: pick('/affiliates', '/employees', '/assignments') },
  { id: 'campaigns', label: 'Campaigns', items: pick('/campaigns', '/landing-pages', '/campaign-parameters') },
  { id: 'traffic', label: 'Traffic', items: pick('/leads', '/rotators', '/tracking-links', '/tracking-links/test', '/tracking-domains', '/postbacks') },
  { id: 'messaging', label: 'Messaging', items: pick('/whatsapp', '/notification-logs') },
  { id: 'finance', label: 'Finance', items: pick('/invoices', '/payments') },
  {
    id: 'platform',
    label: 'Platform',
    items: pick('/integrations', '/platform-links', '/system', '/audit-logs'),
  },
];

/** Phone bottom tabs for the admin console; every other page is under "More". */
export const ADMIN_MOBILE_TABS: readonly { href: string; label: string; icon: NavIconName }[] = [
  { href: '/dashboard', label: 'Home', icon: 'home' },
  { href: '/leads', label: 'Leads', icon: 'leads' },
  { href: '/tracking-links', label: 'Links', icon: 'traffic' },
  { href: '/invoices', label: 'Finance', icon: 'finance' },
];

/** The group holding the current page (its section opens in the sidebar), or null. */
export function activeNavGroup(activeHref?: string | null): NavGroup | null {
  return ADMIN_NAV_GROUPS.find((group) => group.items.some((item) => isNavItemActive(item.href, activeHref))) ?? null;
}

/** True when `href` is the current page or one of its children (e.g. /campaigns/123). */
export function isNavItemActive(href: string, activeHref?: string | null): boolean {
  if (!activeHref) return false;
  return activeHref === href || activeHref.startsWith(`${href}/`);
}

/**
 * The nav href that should show as the current page. A longer match wins, so
 * /tracking-links/test highlights Test partner link and not Tracking Links.
 */
export function activeNavHref(hrefs: readonly string[], activeHref?: string | null): string | null {
  let best: string | null = null;
  for (const href of hrefs) {
    if (!isNavItemActive(href, activeHref)) continue;
    if (!best || href.length > best.length) best = href;
  }
  return best;
}

export const AFFILIATE_NAV = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/postbacks', label: 'Postbacks' },
  { href: '/links', label: 'Links' },
  { href: '/notifications', label: 'Notifications' },
  { href: '/invoices', label: 'Invoices' },
  { href: '/profile', label: 'Profile' },
] as const;

export function assertNoAffiliateLeadsNav(): boolean {
  return !AFFILIATE_NAV.some((item) => /lead/i.test(item.label) || /lead/i.test(item.href));
}
