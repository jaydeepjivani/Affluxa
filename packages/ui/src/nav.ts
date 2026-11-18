export const ADMIN_NAV = [
  { href: '/dashboard', label: 'Dashboard' },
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
