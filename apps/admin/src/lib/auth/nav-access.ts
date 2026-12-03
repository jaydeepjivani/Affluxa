import type { Permission } from '@affluxa/shared';
import { ADMIN_NAV, ADMIN_NAV_GROUPS, type NavGroup } from '@affluxa/ui';
import { safeNextFor } from './home-route';

/**
 * A screen is visible when the signed-in person holds any listed permission.
 * Help and My profile stay available to every staff account.
 */
const NAV_RULES: readonly { href: string; anyOf: readonly Permission[] }[] = [
  { href: '/dashboard', anyOf: ['reports.read'] },
  { href: '/affiliates', anyOf: ['affiliates.manage'] },
  { href: '/campaigns', anyOf: ['campaigns.manage'] },
  { href: '/assignments', anyOf: ['campaigns.manage'] },
  { href: '/landing-pages', anyOf: ['campaigns.manage'] },
  { href: '/campaign-parameters', anyOf: ['campaigns.manage'] },
  { href: '/leads', anyOf: ['leads.read'] },
  { href: '/rotators', anyOf: ['rotators.manage'] },
  { href: '/tracking-links', anyOf: ['leads.manage'] },
  { href: '/tracking-domains', anyOf: ['campaigns.manage'] },
  { href: '/postbacks', anyOf: ['leads.manage'] },
  { href: '/whatsapp', anyOf: ['whatsapp.manage'] },
  { href: '/notification-logs', anyOf: ['notifications.read'] },
  { href: '/invoices', anyOf: ['invoices.manage'] },
  { href: '/payments', anyOf: ['invoices.manage'] },
  { href: '/reports', anyOf: ['reports.read'] },
  { href: '/integrations', anyOf: ['integrations.manage'] },
  { href: '/platform-links', anyOf: ['admin.access'] },
  { href: '/system', anyOf: ['system.settings.manage', 'branding.manage'] },
  { href: '/audit-logs', anyOf: ['audit.read'] },
  { href: '/employees', anyOf: ['employees.manage'] },
];

function ruleFor(pathname: string): (typeof NAV_RULES)[number] | undefined {
  return NAV_RULES.find(
    (rule) => pathname === rule.href || pathname.startsWith(`${rule.href}/`),
  );
}

export function pathAllowed(permissions: readonly string[], path: string): boolean {
  const pathname = path.split('?')[0] || '/';
  if (pathname === '/account' || pathname.startsWith('/account/')) return true;
  if (pathname === '/help' || pathname.startsWith('/help/')) return true;
  const rule = ruleFor(pathname);
  if (!rule) return true;
  return rule.anyOf.some((permission) => permissions.includes(permission));
}

/** First console screen this person may open, or My profile when nothing is assigned. */
export function firstStaffPath(permissions: readonly Permission[]): string {
  for (const item of ADMIN_NAV) {
    if (item.href === '/help') continue;
    if (pathAllowed(permissions, item.href)) return item.href;
  }
  return '/account';
}

/** Honour `next` only when that screen is assigned; otherwise open the first allowed screen. */
export function staffDestination(permissions: readonly Permission[], next: string): string {
  const requested = safeNextFor('admin', next);
  if (pathAllowed(permissions, requested)) return requested;
  return firstStaffPath(permissions);
}

export function filterAdminNav(permissions: readonly string[]): NavGroup[] {
  return ADMIN_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => pathAllowed(permissions, item.href)),
  })).filter((group) => group.items.length > 0);
}
