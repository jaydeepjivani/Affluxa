import type { AppRole } from './index';
import { isAdminRole } from './index';

/** Fine-grained permissions used by server-side checks (UI hiding is not security). */
export const PERMISSIONS = [
  'admin.access',
  'affiliates.manage',
  'campaigns.manage',
  'rotators.manage',
  'leads.read',
  'leads.manage',
  'integrations.manage',
  'whatsapp.manage',
  'notifications.read',
  'invoices.manage',
  'reports.read',
  'reports.export',
  'system.settings.manage',
  'branding.manage',
  'audit.read',
  'employees.manage',
  'affiliate.dashboard.read',
  'affiliate.links.read',
  'affiliate.links.generate',
  'affiliate.postbacks.read',
  'affiliate.postbacks.manage_self',
  'affiliate.notifications.manage_self',
  'affiliate.invoices.read',
  'affiliate.invoices.upload',
  'affiliate.profile.update_self',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<AppRole, readonly Permission[]> = {
  super_admin: PERMISSIONS,
  admin: [
    'admin.access',
    'affiliates.manage',
    'campaigns.manage',
    'rotators.manage',
    'leads.read',
    'leads.manage',
    'integrations.manage',
    'whatsapp.manage',
    'notifications.read',
    'invoices.manage',
    'reports.read',
    'reports.export',
    'system.settings.manage',
    'branding.manage',
    'audit.read',
    'employees.manage',
  ],
  employee: [],
  affiliate: [
    'affiliate.dashboard.read',
    'affiliate.links.read',
    'affiliate.links.generate',
    'affiliate.postbacks.read',
    'affiliate.postbacks.manage_self',
    'affiliate.notifications.manage_self',
    'affiliate.invoices.read',
    'affiliate.invoices.upload',
    'affiliate.profile.update_self',
  ],
};

export function permissionsForRole(role: AppRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

/** Permissions an operator can tick on an employee. Affiliate portal grants are never included. */
export const ASSIGNABLE_STAFF_PERMISSIONS: readonly Permission[] = PERMISSIONS.filter(
  (permission) => !permission.startsWith('affiliate.'),
);

/**
 * admin and super_admin keep the role catalog.
 * employee receives only the grants stored for that person.
 */
export function effectivePermissions(
  role: AppRole,
  grants: readonly string[] = [],
): Permission[] {
  if (role !== 'employee') return [...permissionsForRole(role)];
  const allowed = new Set<string>(ASSIGNABLE_STAFF_PERMISSIONS);
  const resolved: Permission[] = [];
  for (const grant of grants) {
    if (!allowed.has(grant) || resolved.includes(grant as Permission)) continue;
    resolved.push(grant as Permission);
  }
  return resolved;
}

export function roleHasPermission(role: AppRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function assertServerPermission(
  role: AppRole,
  permission: Permission,
): void {
  if (!roleHasPermission(role, permission)) {
    throw new Error('FORBIDDEN');
  }
}

/** Affiliates must never receive lead/customer/dynamic field permissions. */
export function affiliateCanAccessLeads(role: AppRole): boolean {
  return isAdminRole(role) && roleHasPermission(role, 'leads.read');
}
