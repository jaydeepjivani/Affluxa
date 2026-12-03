import { type AppRole, type Permission } from '@affluxa/shared';

export const STAFF_ROLES = ['super_admin', 'admin', 'employee'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export type StaffRecord = {
  id: string;
  display_name: string;
  company_name: string;
  email: string;
  role: StaffRole;
  is_active: boolean;
  /** Stored grants: one id per screen or action, not a bundled permission. */
  permissions: string[];
  created_at: string;
};

export type ModuleNode = {
  id: string;
  label: string;
  /** Sidebar href this grant reveals. Several grants may share one href. */
  href?: string;
  /** Coarse permission implied when this grant is on. */
  permission?: Permission;
  children?: readonly ModuleNode[];
};

/** Parent groups match the sidebar. Each child is one screen or one action. */
export const STAFF_MODULE_TREE: readonly ModuleNode[] = [
  {
    id: 'group:overview',
    label: 'Overview',
    children: [
      { id: 'screen:/dashboard', label: 'Dashboard', href: '/dashboard', permission: 'reports.read' },
      {
        id: 'group:reports',
        label: 'Reports',
        children: [
          { id: 'screen:/reports', label: 'View reports', href: '/reports', permission: 'reports.read' },
          { id: 'reports.export', label: 'Export reports', permission: 'reports.export' },
        ],
      },
    ],
  },
  {
    id: 'group:partners',
    label: 'Partners',
    children: [
      { id: 'affiliates.manage', label: 'Affiliates', href: '/affiliates', permission: 'affiliates.manage' },
      { id: 'employees.manage', label: 'Employees', href: '/employees', permission: 'employees.manage' },
    ],
  },
  {
    id: 'group:campaigns',
    label: 'Campaigns',
    children: [
      { id: 'screen:/campaigns', label: 'Campaigns', href: '/campaigns', permission: 'campaigns.manage' },
      { id: 'screen:/landing-pages', label: 'Landing pages', href: '/landing-pages', permission: 'campaigns.manage' },
      { id: 'screen:/campaign-parameters', label: 'Campaign parameters', href: '/campaign-parameters', permission: 'campaigns.manage' },
      { id: 'screen:/assignments', label: 'Assignments', href: '/assignments', permission: 'campaigns.manage' },
    ],
  },
  {
    id: 'group:traffic',
    label: 'Traffic',
    children: [
      {
        id: 'group:leads',
        label: 'Leads',
        href: '/leads',
        children: [
          { id: 'leads.read', label: 'View', href: '/leads', permission: 'leads.read' },
          { id: 'leads.manage', label: 'Manage', href: '/leads', permission: 'leads.manage' },
        ],
      },
      { id: 'rotators.manage', label: 'Link rotators', href: '/rotators', permission: 'rotators.manage' },
      { id: 'screen:/tracking-links', label: 'Tracking links', href: '/tracking-links', permission: 'leads.manage' },
      { id: 'screen:/tracking-domains', label: 'Tracking domains', href: '/tracking-domains', permission: 'campaigns.manage' },
      { id: 'screen:/postbacks', label: 'Postbacks', href: '/postbacks', permission: 'leads.manage' },
    ],
  },
  {
    id: 'group:messaging',
    label: 'Messaging',
    children: [
      { id: 'whatsapp.manage', label: 'WhatsApp notifications', href: '/whatsapp', permission: 'whatsapp.manage' },
      { id: 'notifications.read', label: 'Notification logs', href: '/notification-logs', permission: 'notifications.read' },
    ],
  },
  {
    id: 'group:finance',
    label: 'Finance',
    children: [
      { id: 'screen:/invoices', label: 'Invoices', href: '/invoices', permission: 'invoices.manage' },
      { id: 'screen:/payments', label: 'Payments', href: '/payments', permission: 'invoices.manage' },
    ],
  },
  {
    id: 'group:platform',
    label: 'Platform',
    children: [
      { id: 'integrations.manage', label: 'Integrations', href: '/integrations', permission: 'integrations.manage' },
      { id: 'admin.access', label: 'Platform links', href: '/platform-links', permission: 'admin.access' },
      {
        id: 'screen:/system',
        label: 'System configuration',
        href: '/system',
        children: [
          { id: 'system.settings.manage', label: 'Settings', href: '/system', permission: 'system.settings.manage' },
          { id: 'branding.manage', label: 'Branding', href: '/system', permission: 'branding.manage' },
        ],
      },
      { id: 'audit.read', label: 'Audit logs', href: '/audit-logs', permission: 'audit.read' },
    ],
  },
];

export function moduleLeaves(nodes: readonly ModuleNode[] = STAFF_MODULE_TREE): ModuleNode[] {
  const leaves: ModuleNode[] = [];
  for (const node of nodes) {
    if (node.children?.length) leaves.push(...moduleLeaves(node.children));
    else leaves.push(node);
  }
  return leaves;
}

const LEAVES = moduleLeaves();
const LEAF_IDS = new Set(LEAVES.map((leaf) => leaf.id));

export function isModuleGrant(id: string): boolean {
  return LEAF_IDS.has(id);
}

/** Turn saved rows, including older bundled permissions, into leaf checkboxes. */
export function expandStoredGrants(stored: readonly string[]): string[] {
  const selected = new Set<string>();
  for (const leaf of LEAVES) {
    if (stored.includes(leaf.id) || (leaf.permission && stored.includes(leaf.permission))) {
      selected.add(leaf.id);
    }
  }
  return [...selected];
}

export function normalizeModuleGrants(ids: readonly string[]): string[] {
  const unique: string[] = [];
  for (const id of ids) {
    if (!LEAF_IDS.has(id) || unique.includes(id)) continue;
    unique.push(id);
  }
  return unique;
}

export function grantImplies(grants: readonly string[], permission: Permission): boolean {
  return LEAVES.some(
    (leaf) =>
      leaf.permission === permission &&
      (grants.includes(leaf.id) || grants.includes(leaf.permission)),
  );
}

export function impliedPermissions(grants: readonly string[]): Permission[] {
  const out: Permission[] = [];
  for (const leaf of LEAVES) {
    if (!leaf.permission) continue;
    if (!grants.includes(leaf.id) && !grants.includes(leaf.permission)) continue;
    if (!out.includes(leaf.permission)) out.push(leaf.permission);
  }
  return out;
}

export function moduleGrantLabel(id: string): string {
  function walk(nodes: readonly ModuleNode[], trail: string[]): string | null {
    for (const node of nodes) {
      const next = [...trail, node.label];
      if (!node.children?.length && node.id === id) return next.join(' / ');
      if (node.children) {
        const found = walk(node.children, node.id.startsWith('group:') ? next : next);
        if (found) return found;
      }
    }
    return null;
  }
  return walk(STAFF_MODULE_TREE, []) ?? id;
}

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
  permissions: string[];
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
  const permissions = role === 'employee' ? normalizeModuleGrants(input.permissions) : [];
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

export function roleTitle(role: AppRole | StaffRole): string {
  if (role === 'super_admin') return 'Super admin';
  if (role === 'admin') return 'Admin';
  if (role === 'employee') return 'Employee';
  return 'Affiliate';
}
