import {
  assertServerPermission,
  type Permission,
} from '@affluxa/shared';
import { requireAdminSession, type SessionProfile } from './session';

export async function requirePermission(
  permission: Permission,
): Promise<SessionProfile> {
  const profile = await requireAdminSession();
  assertServerPermission(profile.role, permission);
  return profile;
}
