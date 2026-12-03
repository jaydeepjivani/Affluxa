import {
  ASSIGNABLE_STAFF_PERMISSIONS,
  effectivePermissions,
  type AppRole,
  type Permission,
} from '@affluxa/shared';

export const STAFF_ROLES = ['super_admin', 'admin', 'employee'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export type StaffRecord = {
  id: string;
  display_name: string;
  company_name: string;
  email: string;
  role: StaffRole;
  is_active: boolean;
  permissions: Permission[];
  created_at: string;
};

export type ServiceResult<T> = { ok: true; value: T } | { ok: false; error: string; status?: number };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type StaffWriteInput = {
  display_name: string;
  company_name: string;
  email: string;
  password: string;
  role: string;
  is_active: boolean;
  permissions: string[];
};

export function validateStaffWrite(
  input: StaffWriteInput,
  options: { passwordRequired: boolean },
): ServiceResult<{
  display_name: string;
  company_name: string;
  email: string;
  password: string | null;
  role: StaffRole;
  is_active: boolean;
  permissions: Permission[];
}> {
  const display_name = input.display_name.trim();
  const company_name = input.company_name.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  if (!display_name) return { ok: false, error: 'Name is required.', status: 400 };
  if (display_name.length > 120) return { ok: false, error: 'Name is too long.', status: 400 };
  if (!company_name) return { ok: false, error: 'Company name is required.', status: 400 };
  if (company_name.length > 160) return { ok: false, error: 'Company name is too long.', status: 400 };
  if (!EMAIL_RE.test(email)) return { ok: false, error: 'Enter a valid email address.', status: 400 };
  if (!STAFF_ROLES.includes(input.role as StaffRole)) {
    return { ok: false, error: 'Role must be super admin, admin, or employee.', status: 400 };
  }
  const role = input.role as StaffRole;
  if (options.passwordRequired && password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters.', status: 400 };
  }
  if (!options.passwordRequired && password.length > 0 && password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters.', status: 400 };
  }
  const permissions = role === 'employee' ? effectivePermissions('employee', input.permissions) : [];
  return {
    ok: true,
    value: {
      display_name,
      company_name,
      email,
      password: password.length > 0 ? password : null,
      role,
      is_active: input.is_active,
      permissions,
    },
  };
}

export function staffChangeError(
  actor: { id: string; role: string },
  existing: { id: string; role: StaffRole } | null,
  next: { role: StaffRole; is_active: boolean },
): string | null {
  if (next.role === 'super_admin' && actor.role !== 'super_admin') {
    return 'Only a super admin can assign the super admin role.';
  }
  if (existing?.role === 'super_admin' && actor.role !== 'super_admin') {
    return 'Only a super admin can change a super admin account.';
  }
  if (existing && existing.id === actor.id && (next.role !== existing.role || !next.is_active)) {
    return 'You cannot change your own role or turn off your own account.';
  }
  return null;
}

export function isStaffRoleName(role: string): role is StaffRole {
  return (STAFF_ROLES as readonly string[]).includes(role);
}

export function permissionLabel(permission: Permission): string {
  const labels: Record<Permission, string> = {
    'admin.access': 'Platform links',
    'affiliates.manage': 'Affiliates',
    'campaigns.manage': 'Campaigns, landing pages, assignments',
    'rotators.manage': 'Link rotators',
    'leads.read': 'View leads',
    'leads.manage': 'Manage leads, tracking links, postbacks',
    'integrations.manage': 'Integrations',
    'whatsapp.manage': 'WhatsApp',
    'notifications.read': 'Notification logs',
    'invoices.manage': 'Invoices and payments',
    'reports.read': 'Dashboard and reports',
    'reports.export': 'Export reports',
    'system.settings.manage': 'System settings',
    'branding.manage': 'Branding',
    'audit.read': 'Audit logs',
    'employees.manage': 'Employees',
    'affiliate.dashboard.read': 'Affiliate dashboard',
    'affiliate.links.read': 'Affiliate links',
    'affiliate.links.generate': 'Generate affiliate links',
    'affiliate.postbacks.read': 'Affiliate postbacks',
    'affiliate.postbacks.manage_self': 'Manage own postbacks',
    'affiliate.notifications.manage_self': 'Own notifications',
    'affiliate.invoices.read': 'Own invoices',
    'affiliate.invoices.upload': 'Upload invoices',
    'affiliate.profile.update_self': 'Affiliate profile',
  };
  return labels[permission];
}

export const EMPLOYEE_PERMISSION_OPTIONS = ASSIGNABLE_STAFF_PERMISSIONS;

export function roleTitle(role: AppRole | StaffRole): string {
  if (role === 'super_admin') return 'Super admin';
  if (role === 'admin') return 'Admin';
  if (role === 'employee') return 'Employee';
  return 'Affiliate';
}
