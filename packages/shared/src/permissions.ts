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
  ],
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
