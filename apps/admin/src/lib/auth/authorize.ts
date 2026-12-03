import { headers } from 'next/headers';
import { roleHasPermission, type AppRole, type Permission } from '@affluxa/shared';
import { grantImplies } from '@/lib/employees/employee-shared';
import { pathAllowed } from './nav-access';
import { requireAdminSession, type SessionProfile } from './session';

async function requestPath(): Promise<string | null> {
  try {
    const headerStore = await headers();
    return headerStore.get('x-affluxa-path');
  } catch {
    return null;
  }
}

async function assertEmployeePath(profile: SessionProfile): Promise<void> {
  if (profile.role !== 'employee') return;
  const path = await requestPath();
  if (path && !pathAllowed(profile.grants, path)) {
    throw new Error('FORBIDDEN');
  }
}

export function sessionAllows(
  profile: { role: AppRole | string; permissions?: readonly string[] },
  permission: Permission,
): boolean {
  if (profile.permissions) return profile.permissions.includes(permission);
  try {
    return roleHasPermission(profile.role as AppRole, permission);
  } catch {
    return false;
  }
}

export async function requirePermission(
  permission: Permission,
): Promise<SessionProfile> {
  const profile = await requireAdminSession();
  await assertEmployeePath(profile);
  const allowed =
    profile.permissions.includes(permission) ||
    (profile.role === 'employee' && grantImplies(profile.grants, permission));
  if (!allowed) throw new Error('FORBIDDEN');
  return profile;
}

export async function requireAnyPermission(
  permissions: readonly Permission[],
): Promise<SessionProfile> {
  const profile = await requireAdminSession();
  await assertEmployeePath(profile);
  const allowed = permissions.some(
    (permission) =>
      profile.permissions.includes(permission) ||
      (profile.role === 'employee' && grantImplies(profile.grants, permission)),
  );
  if (!allowed) throw new Error('FORBIDDEN');
  return profile;
}
