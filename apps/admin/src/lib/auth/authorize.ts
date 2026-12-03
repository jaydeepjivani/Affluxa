import { roleHasPermission, type AppRole, type Permission } from '@affluxa/shared';
import { requireAdminSession, type SessionProfile } from './session';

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
  if (!profile.permissions.includes(permission)) {
    throw new Error('FORBIDDEN');
  }
  return profile;
}

export async function requireAnyPermission(
  permissions: readonly Permission[],
): Promise<SessionProfile> {
  const profile = await requireAdminSession();
  if (!permissions.some((permission) => profile.permissions.includes(permission))) {
    throw new Error('FORBIDDEN');
  }
  return profile;
}
