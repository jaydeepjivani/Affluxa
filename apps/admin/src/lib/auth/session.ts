import { AsyncLocalStorage } from 'node:async_hooks';
import { effectivePermissions, isStaffRole, type AppRole, type Permission } from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';

export type SessionProfile = {
  id: string;
  email: string | null;
  role: AppRole;
  affiliate_id: string | null;
  display_name: string | null;
  company_name: string | null;
  is_active: boolean;
  permissions: Permission[];
};

const requestPermissions = new AsyncLocalStorage<readonly Permission[]>();

/** Permissions for the staff request currently rendering, when a session was loaded. */
export function currentRequestPermissions(): readonly Permission[] | undefined {
  return requestPermissions.getStore();
}

async function loadGrants(
  supabase: Awaited<ReturnType<typeof createClient>>,
  role: AppRole,
  profileId: string,
): Promise<Permission[]> {
  if (role !== 'employee') return effectivePermissions(role);
  const { data, error } = await supabase
    .from('profile_permissions')
    .select('permission')
    .eq('profile_id', profileId);
  if (error) return [];
  return effectivePermissions(
    role,
    (data ?? []).map((row) => String(row.permission)),
  );
}

export async function requireAdminSession(): Promise<SessionProfile> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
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

  const permissions = await loadGrants(supabase, profile.role as AppRole, profile.id);
  const session: SessionProfile = {
    id: profile.id,
    email: profile.email,
    role: profile.role as AppRole,
    affiliate_id: profile.affiliate_id,
    display_name: profile.display_name,
    company_name: profile.company_name ?? null,
    is_active: profile.is_active,
    permissions,
  };
  requestPermissions.enterWith(permissions);
  return session;
}

/** Permissions of the signed-in staff user, used to choose a landing screen after login. */
export async function loadSignedInStaffPermissions(): Promise<Permission[] | null> {
  try {
    const profile = await requireAdminSession();
    return profile.permissions;
  } catch {
    return null;
  }
}
