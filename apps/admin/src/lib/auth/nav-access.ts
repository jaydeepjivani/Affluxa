import type { Permission } from '@affluxa/shared';
import { ADMIN_NAV, ADMIN_NAV_GROUPS, type NavGroup } from '@affluxa/ui';
import { moduleLeaves, type ModuleNode } from '@/lib/employees/employee-shared';
import { safeNextFor } from './home-route';

const LEAVES = moduleLeaves();

function covers(leaf: ModuleNode, pathname: string): boolean {
  if (!leaf.href) return false;
  return pathname === leaf.href || pathname.startsWith(`${leaf.href}/`);
}

function leafGranted(grants: readonly string[], leaf: ModuleNode): boolean {
  if (grants.includes(leaf.id)) return true;
  return Boolean(leaf.permission && grants.includes(leaf.permission));
}

/**
 * A screen is visible when a grant for that exact screen is on.
 * Older bundled permissions (for example campaigns.manage) still open every
 * screen that permission used to cover. Help and My profile stay available.
 */
export function pathAllowed(grants: readonly string[], path: string): boolean {
  const pathname = path.split('?')[0] || '/';
  if (pathname === '/account' || pathname.startsWith('/account/')) return true;
  if (pathname === '/help' || pathname.startsWith('/help/')) return true;
  const matches = LEAVES.filter((leaf) => covers(leaf, pathname));
  if (matches.length === 0) return true;
  return matches.some((leaf) => leafGranted(grants, leaf));
}

export function screenGrantsPermission(
  grants: readonly string[],
  path: string,
  permission: Permission,
): boolean {
  const pathname = path.split('?')[0] || '/';
  return LEAVES.some(
    (leaf) =>
      leaf.permission === permission &&
      covers(leaf, pathname) &&
      leafGranted(grants, leaf),
  );
}

/** First console screen this person may open, or My profile when nothing is assigned. */
export function firstStaffPath(grants: readonly string[]): string {
  for (const item of ADMIN_NAV) {
    if (item.href === '/help') continue;
    if (pathAllowed(grants, item.href)) return item.href;
  }
  return '/account';
}

/** Honour `next` only when that screen is assigned; otherwise open the first allowed screen. */
export function staffDestination(grants: readonly string[], next: string): string {
  const requested = safeNextFor('admin', next);
  if (pathAllowed(grants, requested)) return requested;
  return firstStaffPath(grants);
}

export function filterAdminNav(grants: readonly string[]): NavGroup[] {
  return ADMIN_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => pathAllowed(grants, item.href)),
  })).filter((group) => group.items.length > 0);
}
