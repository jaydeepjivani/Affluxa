import { auditChangeMetadata, effectivePermissions, type Permission } from '@affluxa/shared';
import { createServiceClient } from '@/lib/supabase/service';
import type { SessionProfile } from '@/lib/auth/session';
import {
  isStaffRoleName,
  STAFF_ROLES,
  staffChangeError,
  validateStaffWrite,
  type ServiceResult,
  type StaffRecord,
  type StaffRole,
  type StaffWriteInput,
} from './employee-shared';

export {
  expandStoredGrants,
  moduleGrantLabel,
  permissionLabel,
  roleTitle,
  staffChangeError,
  STAFF_ROLES,
  validateStaffWrite,
  type StaffRecord,
  type StaffRole,
  type StaffWriteInput,
} from './employee-shared';

async function writeAudit(
  actorId: string,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown>,
): Promise<void> {
  const service = createServiceClient();
  await service.from('admin_audit_logs').insert({
    actor_id: actorId,
    action,
    resource_type: 'profile',
    resource_id: resourceId,
    metadata,
  });
}

async function grantsFor(ids: string[]): Promise<Map<string, Permission[]>> {
  const map = new Map<string, Permission[]>();
  if (ids.length === 0) return map;
  const service = createServiceClient();
  const { data, error } = await service.from('profile_permissions').select('profile_id, permission').in('profile_id', ids);
  if (error) return map;
  for (const row of data ?? []) {
    const list = map.get(row.profile_id) ?? [];
    list.push(row.permission as Permission);
    map.set(row.profile_id, list);
  }
  return map;
}

function toRecord(
  row: {
    id: string;
    display_name: string | null;
    company_name: string | null;
    email: string | null;
    role: string;
    is_active: boolean;
    created_at: string;
  },
  grants: readonly string[],
): StaffRecord | null {
  if (!isStaffRoleName(row.role) || !row.email) return null;
  return {
    id: row.id,
    display_name: row.display_name?.trim() || row.email,
    company_name: row.company_name?.trim() || '',
    email: row.email,
    role: row.role,
    is_active: row.is_active,
    permissions: row.role === 'employee' ? [...grants] : [...effectivePermissions(row.role)],
    created_at: row.created_at,
  };
}

export async function listStaff(): Promise<ServiceResult<StaffRecord[]>> {
  let service;
  try {
    service = createServiceClient();
  } catch {
    return { ok: false, error: 'SUPABASE_SERVICE_ROLE_KEY is required to manage employees.', status: 503 };
  }
  const { data, error } = await service
    .from('profiles')
    .select('id, display_name, company_name, email, role, is_active, created_at')
    .in('role', [...STAFF_ROLES])
    .is('deleted_at', null)
    .order('created_at', { ascending: false });
  if (error) return { ok: false, error: 'Could not load employees.', status: 500 };
  const rows = data ?? [];
  const grants = await grantsFor(rows.filter((row) => row.role === 'employee').map((row) => row.id));
  const records = rows
    .map((row) => toRecord(row, grants.get(row.id) ?? []))
    .filter((row): row is StaffRecord => row !== null);
  return { ok: true, value: records };
}

export async function getStaff(id: string): Promise<ServiceResult<StaffRecord>> {
  const listed = await listStaff();
  if (!listed.ok) return listed;
  const found = listed.value.find((row) => row.id === id);
  if (!found) return { ok: false, error: 'Employee not found.', status: 404 };
  return { ok: true, value: found };
}

async function replaceGrants(profileId: string, role: StaffRole, permissions: readonly string[]): Promise<string | null> {
  const service = createServiceClient();
  const { error: deleteError } = await service.from('profile_permissions').delete().eq('profile_id', profileId);
  if (deleteError) return deleteError.message;
  if (role !== 'employee' || permissions.length === 0) return null;
  const { error } = await service.from('profile_permissions').insert(
    permissions.map((permission) => ({ profile_id: profileId, permission })),
  );
  return error ? error.message : null;
}

async function activeSuperAdminCount(): Promise<number> {
  const service = createServiceClient();
  const { count, error } = await service
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('role', 'super_admin')
    .eq('is_active', true)
    .is('deleted_at', null);
  if (error || count === null) return 1;
  return count;
}

export async function createStaff(
  input: StaffWriteInput,
  actor: Pick<SessionProfile, 'id' | 'role'>,
): Promise<ServiceResult<StaffRecord>> {
  const parsed = validateStaffWrite(input, { passwordRequired: true });
  if (!parsed.ok) return parsed;
  const policy = staffChangeError(actor, null, parsed.value);
  if (policy) return { ok: false, error: policy, status: 403 };

  let service;
  try {
    service = createServiceClient();
  } catch {
    return { ok: false, error: 'SUPABASE_SERVICE_ROLE_KEY is required to create employees.', status: 503 };
  }

  const { data: created, error: createError } = await service.auth.admin.createUser({
    email: parsed.value.email,
    password: parsed.value.password ?? '',
    email_confirm: true,
    user_metadata: {
      display_name: parsed.value.display_name,
      company_name: parsed.value.company_name,
    },
  });
  if (createError || !created.user) {
    const message = createError?.message ?? 'Could not create the login.';
    if (/already|registered|exists/i.test(message)) {
      return { ok: false, error: 'An account with that email already exists.', status: 400 };
    }
    return { ok: false, error: message, status: 400 };
  }

  const { error: profileError } = await service.from('profiles').upsert(
    {
      id: created.user.id,
      role: parsed.value.role,
      affiliate_id: null,
      email: parsed.value.email,
      display_name: parsed.value.display_name,
      company_name: parsed.value.company_name,
      is_active: parsed.value.is_active,
    },
    { onConflict: 'id' },
  );
  if (profileError) {
    await service.auth.admin.deleteUser(created.user.id);
    return { ok: false, error: 'The login was created but the profile could not be saved.', status: 500 };
  }

  const grantError = await replaceGrants(created.user.id, parsed.value.role, parsed.value.permissions);
  if (grantError) {
    return { ok: false, error: 'Employee saved but permissions could not be stored.', status: 500 };
  }

  await writeAudit(
    actor.id,
    'employee.create',
    created.user.id,
    auditChangeMetadata(null, {
      email: parsed.value.email,
      display_name: parsed.value.display_name,
      company_name: parsed.value.company_name,
      role: parsed.value.role,
      is_active: parsed.value.is_active,
      permissions: parsed.value.permissions,
    }),
  );

  const loaded = await getStaff(created.user.id);
  return loaded.ok ? loaded : { ok: true, value: { id: created.user.id, ...parsed.value, password: undefined, permissions: parsed.value.permissions, created_at: new Date().toISOString() } as StaffRecord };
}

export async function updateStaff(
  id: string,
  input: StaffWriteInput,
  actor: Pick<SessionProfile, 'id' | 'role'>,
): Promise<ServiceResult<StaffRecord>> {
  const existing = await getStaff(id);
  if (!existing.ok) return existing;
  const parsed = validateStaffWrite(input, { passwordRequired: false });
  if (!parsed.ok) return parsed;
  const policy = staffChangeError(actor, existing.value, parsed.value);
  if (policy) return { ok: false, error: policy, status: 403 };

  const removingLastSuperAdmin =
    existing.value.role === 'super_admin' &&
    existing.value.is_active &&
    (parsed.value.role !== 'super_admin' || !parsed.value.is_active);
  if (removingLastSuperAdmin && (await activeSuperAdminCount()) <= 1) {
    return { ok: false, error: 'At least one active super admin is required.', status: 400 };
  }

  let service;
  try {
    service = createServiceClient();
  } catch {
    return { ok: false, error: 'SUPABASE_SERVICE_ROLE_KEY is required to update employees.', status: 503 };
  }

  const authPatch: { email?: string; password?: string; email_confirm?: boolean } = {};
  if (parsed.value.email !== existing.value.email) {
    authPatch.email = parsed.value.email;
    authPatch.email_confirm = true;
  }
  if (parsed.value.password) authPatch.password = parsed.value.password;
  if (authPatch.email || authPatch.password) {
    const { error: authError } = await service.auth.admin.updateUserById(id, authPatch);
    if (authError) return { ok: false, error: authError.message, status: 400 };
  }

  const { error: profileError } = await service
    .from('profiles')
    .update({
      role: parsed.value.role,
      email: parsed.value.email,
      display_name: parsed.value.display_name,
      company_name: parsed.value.company_name,
      is_active: parsed.value.is_active,
      affiliate_id: null,
    })
    .eq('id', id);
  if (profileError) return { ok: false, error: 'Could not update the employee profile.', status: 500 };

  const grantError = await replaceGrants(id, parsed.value.role, parsed.value.permissions);
  if (grantError) return { ok: false, error: 'Profile saved but permissions could not be updated.', status: 500 };

  await writeAudit(
    actor.id,
    'employee.update',
    id,
    auditChangeMetadata(
      {
        email: existing.value.email,
        display_name: existing.value.display_name,
        company_name: existing.value.company_name,
        role: existing.value.role,
        is_active: existing.value.is_active,
        permissions: existing.value.permissions,
      },
      {
        email: parsed.value.email,
        display_name: parsed.value.display_name,
        company_name: parsed.value.company_name,
        role: parsed.value.role,
        is_active: parsed.value.is_active,
        permissions: parsed.value.permissions,
        ...(parsed.value.password ? { password_reset: 'yes' } : {}),
      },
    ),
  );

  return getStaff(id);
}
