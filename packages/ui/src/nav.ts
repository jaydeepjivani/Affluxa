export const ADMIN_NAV = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/help', label: 'Help & Guides' },
  { href: '/affiliates', label: 'Affiliates' },
  { href: '/campaigns', label: 'Campaigns' },
  { href: '/assignments', label: 'Assignments' },
  { href: '/landing-pages', label: 'Landing Pages' },
  { href: '/campaign-parameters', label: 'Campaign Parameters' },
  { href: '/leads', label: 'Leads' },
  { href: '/rotators', label: 'Link Rotators' },
  { href: '/tracking-links', label: 'Tracking Links' },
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
export type NavGroup = { label: string; items: readonly NavItem[] };

function pick(...hrefs: string[]): NavItem[] {
  return hrefs.map((href) => {
    const item = ADMIN_NAV.find((entry) => entry.href === href);
    if (!item) throw new Error(`Unknown admin nav href: ${href}`);
    return item;
  });
}

/** ADMIN_NAV grouped for the sidebar. Every ADMIN_NAV item appears exactly once. */
export const ADMIN_NAV_GROUPS: readonly NavGroup[] = [
  { label: 'Overview', items: pick('/dashboard', '/reports', '/help') },
  { label: 'Partners', items: pick('/affiliates', '/assignments') },
  { label: 'Campaigns', items: pick('/campaigns', '/landing-pages', '/campaign-parameters') },
  { label: 'Traffic', items: pick('/leads', '/rotators', '/tracking-links', '/postbacks') },
  { label: 'Messaging', items: pick('/whatsapp', '/notification-logs') },
  { label: 'Finance', items: pick('/invoices', '/payments') },
  {
    label: 'Platform',
    items: pick('/integrations', '/platform-links', '/system', '/audit-logs'),
  },
];

/** True when `href` is the current page or one of its children (e.g. /campaigns/123). */
export function isNavItemActive(href: string, activeHref?: string | null): boolean {
  if (!activeHref) return false;
  return activeHref === href || activeHref.startsWith(`${href}/`);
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
