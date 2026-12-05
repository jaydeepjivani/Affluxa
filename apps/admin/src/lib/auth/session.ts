import { AsyncLocalStorage } from 'node:async_hooks';
import { cache } from 'react';
import { effectivePermissions, isStaffRole, type AppRole, type Permission } from '@affluxa/shared';
import { impliedPermissions } from '@/lib/employees/employee-shared';
import { createClient } from '@/lib/supabase/server';
import { readVerifiedUser } from './verified-user';

export type SessionProfile = {
  id: string;
  email: string | null;
  role: AppRole;
  affiliate_id: string | null;
  display_name: string | null;
  company_name: string | null;
  is_active: boolean;
  /** Coarse permissions used by server checks. */
  permissions: Permission[];
  /** Exact module grants. Admins hold the role catalog; employees hold screen ids. */
  grants: string[];
};

const requestPermissions = new AsyncLocalStorage<readonly string[]>();

/** Module grants for the staff request currently rendering, when a session was loaded. */
export function currentRequestPermissions(): readonly string[] | undefined {
  return requestPermissions.getStore();
}

async function loadStoredGrants(
  supabase: Awaited<ReturnType<typeof createClient>>,
  role: AppRole,
  profileId: string,
): Promise<string[]> {
  if (role !== 'employee') return [...effectivePermissions(role)];
  const { data, error } = await supabase
    .from('profile_permissions')
    .select('permission')
    .eq('profile_id', profileId);
  if (error) return [];
  return (data ?? []).map((row) => String(row.permission));
}

async function loadAdminSession(): Promise<SessionProfile> {
  const supabase = await createClient();
  const user = await readVerifiedUser(supabase);

  if (!user) {
    throw new Error('UNAUTHENTICATED');
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, email, role, affiliate_id, display_name, company_name, is_active')
    .eq('id', user.id)
    .is('deleted_at', null)
    .maybeSingle();

  if (profileError || !profile) {
    throw new Error('PROFILE_REQUIRED');
  }

  if (!profile.is_active) {
    throw new Error('INACTIVE');
  }

  if (!isStaffRole(profile.role as AppRole)) {
    throw new Error('FORBIDDEN');
  }

  const role = profile.role as AppRole;
  const grants = await loadStoredGrants(supabase, role, profile.id);
  const permissions = role === 'employee' ? impliedPermissions(grants) : effectivePermissions(role);
  const session: SessionProfile = {
    id: profile.id,
    email: profile.email,
    role,
    affiliate_id: profile.affiliate_id,
    display_name: profile.display_name,
    company_name: profile.company_name ?? null,
    is_active: profile.is_active,
    permissions,
    grants,
  };
  requestPermissions.enterWith(grants);
  return session;
}

/** One profile load per request. Role and grants are still read from the database on that request. */
export const requireAdminSession = cache(loadAdminSession);

/** Permissions of the signed-in staff user, used to choose a landing screen after login. */
export async function loadSignedInStaffPermissions(): Promise<string[] | null> {
  try {
    const profile = await requireAdminSession();
    return profile.grants;
  } catch {
    return null;
  }
}
