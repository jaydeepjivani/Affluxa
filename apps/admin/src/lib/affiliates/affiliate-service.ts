import {
  sanitizeAffiliateSearch,
  validateAffiliateInvite,
  auditChangeMetadata,
  readOptionalAffiliatePassword,
  validateAffiliateLoginPassword,
  validateAffiliateWrite,
  type AffiliateAdminRecord,
  type AffiliateUserSummary,
} from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { resolvePartnerScope } from './partner-scope';

const COMPANY_COLS =
  'id, name, legal_name, company_email, company_address, primary_contact_name, status, external_affiliate_id, manager_id, short_code, created_at, updated_at';

export type ManagerOption = {
  id: string;
  company_name: string;
  display_name: string;
};

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

function affiliateSnapshot(record: Pick<AffiliateAdminRecord, 'name' | 'legal_name' | 'company_email' | 'company_address' | 'primary_contact_name' | 'status' | 'external_affiliate_id' | 'manager_id' | 'internal_notes'>): Record<string, unknown> {
  return {
    name: record.name,
    legal_name: record.legal_name,
    company_email: record.company_email,
    company_address: record.company_address,
    primary_contact_name: record.primary_contact_name,
    status: record.status,
    external_affiliate_id: record.external_affiliate_id,
    manager_id: record.manager_id,
    internal_notes: record.internal_notes,
  };
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

async function writeAudit(
  actorId: string,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown> = {},
): Promise<string | null> {
  const supabase = await createClient();
  const { error } = await supabase.from('admin_audit_logs').insert({
    actor_id: actorId,
    action,
    resource_type: 'affiliate_company',
    resource_id: resourceId,
    metadata,
  });
  return error ? error.message : null;
}

async function loadNotesMap(
  affiliateIds: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (affiliateIds.length === 0) return map;
  const supabase = await createClient();
  const { data } = await supabase
    .from('affiliate_admin_notes')
    .select('affiliate_id, notes')
    .in('affiliate_id', affiliateIds);
  for (const row of data ?? []) {
    map.set(row.affiliate_id, row.notes ?? '');
  }
  return map;
}

async function upsertNotes(
  affiliateId: string,
  notes: string,
  actorId: string,
): Promise<string | null> {
  const supabase = await createClient();
  const { error } = await supabase.from('affiliate_admin_notes').upsert(
    {
      affiliate_id: affiliateId,
      notes,
      updated_by: actorId,
    },
    { onConflict: 'affiliate_id' },
  );
  return error ? error.message : null;
}

async function loadUsersForAffiliates(
  affiliateIds: string[],
): Promise<Map<string, AffiliateUserSummary[]>> {
  const map = new Map<string, AffiliateUserSummary[]>();
  if (affiliateIds.length === 0) return map;
  const supabase = await createClient();
  const { data } = await supabase
    .from('profiles')
    .select('id, email, display_name, is_active, role, affiliate_id')
    .in('affiliate_id', affiliateIds)
    .eq('role', 'affiliate')
    .is('deleted_at', null);
  for (const row of data ?? []) {
    if (!row.affiliate_id) continue;
    const list = map.get(row.affiliate_id) ?? [];
    list.push({
      id: row.id,
      email: row.email,
      display_name: row.display_name,
      is_active: row.is_active,
      role: 'affiliate',
    });
    map.set(row.affiliate_id, list);
  }
  return map;
}

type ManagerName = { company_name: string | null; display_name: string | null };

function mergeAdminRecord(
  row: Record<string, unknown>,
  notes: string,
  users: AffiliateUserSummary[] = [],
  manager?: ManagerName | null,
): AffiliateAdminRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    legal_name: (row.legal_name as string | null) ?? null,
    company_email: (row.company_email as string | null) ?? null,
    company_address: (row.company_address as string | null) ?? null,
    primary_contact_name: (row.primary_contact_name as string | null) ?? null,
    status: row.status as AffiliateAdminRecord['status'],
    external_affiliate_id: (row.external_affiliate_id as string | null) ?? null,
    short_code: row.short_code == null ? null : String(row.short_code),
    manager_id: (row.manager_id as string | null) ?? null,
    manager_dba: manager?.company_name?.trim() || null,
    manager_display_name: manager?.display_name?.trim() || null,
    internal_notes: notes,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    users,
  };
}

async function loadManagerNames(ids: string[]): Promise<Map<string, ManagerName>> {
  const map = new Map<string, ManagerName>();
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return map;
  const supabase = await createClient();
  const { data } = await supabase
    .from('profiles')
    .select('id, company_name, display_name')
    .in('id', unique);
  for (const row of data ?? []) {
    map.set(String(row.id), {
      company_name: (row.company_name as string | null) ?? null,
      display_name: (row.display_name as string | null) ?? null,
    });
  }
  return map;
}

async function assertActiveEmployee(id: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', id)
    .eq('role', 'employee')
    .eq('is_active', true)
    .is('deleted_at', null)
    .maybeSingle();
  return Boolean(data);
}

/** Active employees for the manager dropdown, ordered by company name (DBA). */
export async function listManagerOptions(includeId?: string | null): Promise<ManagerOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('id, company_name, display_name, email')
    .eq('role', 'employee')
    .eq('is_active', true)
    .is('deleted_at', null);
  if (error) return [];
  const options: ManagerOption[] = (data ?? []).map((row) => ({
    id: String(row.id),
    company_name: String(row.company_name ?? '').trim() || String(row.display_name ?? row.email ?? 'Employee'),
    display_name: String(row.display_name ?? row.email ?? '').trim(),
  }));
  if (includeId && !options.some((option) => option.id === includeId)) {
    const names = await loadManagerNames([includeId]);
    const current = names.get(includeId);
    if (current) {
      options.push({
        id: includeId,
        company_name: current.company_name?.trim() || current.display_name?.trim() || 'Employee',
        display_name: current.display_name?.trim() || '',
      });
    }
  }
  options.sort((a, b) => a.company_name.localeCompare(b.company_name) || a.display_name.localeCompare(b.display_name));
  return options;
}

export async function listAffiliates(options?: {
  status?: string;
  q?: string;
  /** Employee profile id, or `none` for partners with no manager. Ignored for employees. */
  manager?: string;
}): Promise<ServiceResult<AffiliateAdminRecord[]>> {
  const scope = await resolvePartnerScope();
  const supabase = await createClient();
  let query = supabase
    .from('affiliate_companies')
    .select(COMPANY_COLS)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  if (scope.mode === 'assigned') {
    query = query.eq('manager_id', scope.managerId);
  } else if (options?.manager === 'none') {
    query = query.is('manager_id', null);
  } else if (options?.manager) {
    if (!isUuid(options.manager)) {
      return { ok: false, error: 'manager filter is invalid.', status: 400 };
    }
    query = query.eq('manager_id', options.manager);
  }

  if (options?.status) {
    if (!['active', 'suspended', 'inactive'].includes(options.status)) {
      return { ok: false, error: 'status filter is invalid.', status: 400 };
    }
    query = query.eq('status', options.status);
  }
  if (options?.q) {
    const q = sanitizeAffiliateSearch(options.q);
    if (q) {
      // Values are sanitized to avoid PostgREST filter metacharacters.
      query = query.or(
        `name.ilike.%${q}%,company_email.ilike.%${q}%,external_affiliate_id.ilike.%${q}%`,
      );
    }
  }

  const { data, error } = await query;
  if (error) {
    return { ok: false, error: 'Failed to list affiliates.', status: 500 };
  }

  const ids = (data ?? []).map((row) => row.id as string);
  const managerIds = (data ?? []).map((row) => row.manager_id as string | null).filter((id): id is string => Boolean(id));
  const [notes, users, managers] = await Promise.all([
    loadNotesMap(ids),
    loadUsersForAffiliates(ids),
    loadManagerNames(managerIds),
  ]);

  return {
    ok: true,
    value: (data ?? []).map((row) =>
      mergeAdminRecord(
        row as Record<string, unknown>,
        notes.get(row.id) ?? '',
        users.get(row.id) ?? [],
        row.manager_id ? managers.get(String(row.manager_id)) : null,
      ),
    ),
  };
}

export async function getAffiliate(
  id: string,
): Promise<ServiceResult<AffiliateAdminRecord>> {
  if (!isUuid(id)) {
    return { ok: false, error: 'Affiliate not found.', status: 404 };
  }
  const scope = await resolvePartnerScope();
  const supabase = await createClient();
  let query = supabase
    .from('affiliate_companies')
    .select(COMPANY_COLS)
    .eq('id', id)
    .is('deleted_at', null);
  if (scope.mode === 'assigned') {
    query = query.eq('manager_id', scope.managerId);
  }
  const { data, error } = await query.maybeSingle();

  if (error) {
    return { ok: false, error: 'Failed to load affiliate.', status: 500 };
  }
  if (!data) {
    return { ok: false, error: 'Affiliate not found.', status: 404 };
  }

  const [notes, users, managers] = await Promise.all([
    loadNotesMap([id]),
    loadUsersForAffiliates([id]),
    data.manager_id ? loadManagerNames([String(data.manager_id)]) : Promise.resolve(new Map()),
  ]);

  return {
    ok: true,
    value: mergeAdminRecord(
      data as Record<string, unknown>,
      notes.get(id) ?? '',
      users.get(id) ?? [],
      data.manager_id ? managers.get(String(data.manager_id)) : null,
    ),
  };
}

export async function createAffiliate(
  input: unknown,
  actorId: string,
): Promise<ServiceResult<AffiliateAdminRecord>> {
  const parsed = validateAffiliateWrite(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }
  const login = readOptionalAffiliatePassword(input);
  if (!login.ok) return { ok: false, error: login.error, status: 400 };
  if (login.password && !parsed.value.company_email) {
    return { ok: false, error: 'company_email is required when setting a login password.', status: 400 };
  }

  const scope = await resolvePartnerScope();
  let manager_id = parsed.value.manager_id;
  if (scope.mode === 'assigned') {
    manager_id = scope.managerId;
  } else if (manager_id && !(await assertActiveEmployee(manager_id))) {
    return { ok: false, error: 'Manager must be an active employee.', status: 400 };
  }

  const supabase = await createClient();
  const { internal_notes, manager_id: _ignored, ...company } = parsed.value;
  const { data, error } = await supabase
    .from('affiliate_companies')
    .insert({ ...company, manager_id })
    .select(COMPANY_COLS)
    .maybeSingle();

  if (error || !data) {
    const duplicate = error?.code === '23505';
    return {
      ok: false,
      error: duplicate
        ? 'external_affiliate_id already exists.'
        : 'Failed to create affiliate.',
      status: duplicate ? 409 : 500,
    };
  }

  const notesError = await upsertNotes(data.id, internal_notes, actorId);
  if (notesError) {
    return { ok: false, error: 'Affiliate created but notes failed to save.', status: 500 };
  }

  let portalUserId: string | null = null;
  if (login.password && parsed.value.company_email) {
    const provisioned = await createAffiliateLogin({
      affiliateId: data.id,
      email: parsed.value.company_email,
      displayName: parsed.value.primary_contact_name,
      password: login.password,
      isActive: parsed.value.status === 'active',
    });
    if (!provisioned.ok) {
      const { error: rollbackError } = await supabase.from('affiliate_companies').delete().eq('id', data.id);
      return rollbackError
        ? {
            ok: false,
            error: `${provisioned.error} The company could not be removed automatically.`,
            status: 500,
          }
        : provisioned;
    }
    portalUserId = provisioned.value.user_id;
  }

  const auditError = await writeAudit(
    actorId,
    'affiliate.create',
    data.id,
    auditChangeMetadata(null, {
      name: data.name,
      legal_name: data.legal_name,
      company_email: data.company_email,
      company_address: data.company_address,
      primary_contact_name: data.primary_contact_name,
      status: data.status,
      external_affiliate_id: data.external_affiliate_id,
      manager_id: data.manager_id,
      internal_notes,
      portal_user_id: portalUserId,
    }),
  );
  if (auditError) {
    return {
      ok: false,
      error: 'Affiliate created but audit log failed.',
      status: 500,
    };
  }

  return getAffiliate(data.id);
}

export async function updateAffiliate(
  id: string,
  input: unknown,
  actorId: string,
): Promise<ServiceResult<AffiliateAdminRecord>> {
  const parsed = validateAffiliateWrite(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }

  const scope = await resolvePartnerScope();
  const existing = await getAffiliate(id);
  if (scope.mode === 'assigned' && !existing.ok) return existing;

  let manager_id = parsed.value.manager_id;
  if (scope.mode === 'all') {
    if (manager_id && !(await assertActiveEmployee(manager_id))) {
      return { ok: false, error: 'Manager must be an active employee.', status: 400 };
    }
  }

  const supabase = await createClient();
  const { internal_notes, manager_id: _ignored, ...company } = parsed.value;
  let update = supabase.from('affiliate_companies').update(scope.mode === 'all' ? { ...company, manager_id } : company).eq('id', id);
  if (scope.mode === 'assigned') {
    update = update.eq('manager_id', scope.managerId);
  }
  const { data, error } = await update.select(COMPANY_COLS).maybeSingle();

  if (error) {
    const duplicate = error.code === '23505';
    return {
      ok: false,
      error: duplicate
        ? 'external_affiliate_id already exists.'
        : 'Failed to update affiliate.',
      status: duplicate ? 409 : 500,
    };
  }
  if (!data) {
    return { ok: false, error: 'Affiliate not found.', status: 404 };
  }

  const notesError = await upsertNotes(id, internal_notes, actorId);
  if (notesError) {
    return { ok: false, error: 'Affiliate updated but notes failed to save.', status: 500 };
  }

  const auditError = await writeAudit(
    actorId,
    'affiliate.update',
    id,
    auditChangeMetadata(existing.ok ? affiliateSnapshot(existing.value) : null, {
      name: data.name,
      legal_name: data.legal_name,
      company_email: data.company_email,
      company_address: data.company_address,
      primary_contact_name: data.primary_contact_name,
      status: data.status,
      external_affiliate_id: data.external_affiliate_id,
      manager_id: data.manager_id,
      internal_notes,
    }),
  );
  if (auditError) {
    return {
      ok: false,
      error: 'Affiliate updated but audit log failed.',
      status: 500,
    };
  }

  return getAffiliate(id);
}

export async function setAffiliateStatus(
  id: string,
  status: string,
  actorId: string,
): Promise<ServiceResult<AffiliateAdminRecord>> {
  const nextStatus = String(status ?? '');
  if (!['active', 'suspended', 'inactive'].includes(nextStatus)) {
    return { ok: false, error: 'status is invalid.', status: 400 };
  }

  const existing = await getAffiliate(id);
  if (!existing.ok) return existing;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('affiliate_companies')
    .update({ status: nextStatus })
    .eq('id', id)
    .select('id, status')
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: 'Failed to update status.', status: 500 };
  }

  // Suspend/deactivate locks portal users. Reactivation does not blanket-enable
  // users (avoids re-enabling individually disabled accounts).
  if (nextStatus === 'suspended' || nextStatus === 'inactive') {
    await supabase
      .from('profiles')
      .update({ is_active: false })
      .eq('affiliate_id', id)
      .eq('role', 'affiliate');
  }

  const auditError = await writeAudit(
    actorId,
    'affiliate.status_change',
    id,
    auditChangeMetadata({ status: existing.value.status }, { status: nextStatus }),
  );
  if (auditError) {
    return {
      ok: false,
      error: 'Status updated but audit log failed.',
      status: 500,
    };
  }

  return getAffiliate(id);
}

export async function inviteAffiliateUser(
  affiliateId: string,
  input: unknown,
  actorId: string,
): Promise<ServiceResult<{ user_id: string; email: string }>> {
  const affiliate = await getAffiliate(affiliateId);
  if (!affiliate.ok) return affiliate;

  const parsed = validateAffiliateInvite(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }

  let service;
  try {
    service = createServiceClient();
  } catch {
    return {
      ok: false,
      error:
        'SUPABASE_SERVICE_ROLE_KEY is required for invitations (server-only).',
      status: 503,
    };
  }

  const redirectTo = `${process.env.NEXT_PUBLIC_APP_URL ?? ''}/auth/callback`;
  const { data: invited, error: inviteError } =
    await service.auth.admin.inviteUserByEmail(parsed.value.email, {
      redirectTo: redirectTo || undefined,
      data: {
        affiliate_id: affiliateId,
        display_name: parsed.value.display_name,
      },
    });

  if (inviteError || !invited.user) {
    return {
      ok: false,
      error: inviteError?.message ?? 'Failed to invite user.',
      status: 400,
    };
  }

  const { error: profileError } = await service.from('profiles').upsert(
    {
      id: invited.user.id,
      role: 'affiliate',
      affiliate_id: affiliateId,
      email: parsed.value.email,
      display_name: parsed.value.display_name,
      is_active: affiliate.value.status === 'active',
    },
    { onConflict: 'id' },
  );

  if (profileError) {
    return {
      ok: false,
      error: 'Auth user invited but profile provisioning failed.',
      status: 500,
    };
  }

  const auditError = await writeAudit(
    actorId,
    'affiliate.invite',
    affiliateId,
    auditChangeMetadata(null, {
      email: parsed.value.email,
      display_name: parsed.value.display_name,
      user_id: invited.user.id,
    }),
  );
  if (auditError) {
    return {
      ok: false,
      error: 'Invite succeeded but audit log failed.',
      status: 500,
    };
  }

  return {
    ok: true,
    value: { user_id: invited.user.id, email: parsed.value.email },
  };
}

export async function requestAffiliatePasswordReset(
  affiliateId: string,
  userId: string,
  actorId: string,
): Promise<ServiceResult<{ email: string }>> {
  const affiliate = await getAffiliate(affiliateId);
  if (!affiliate.ok) return affiliate;

  const user = (affiliate.value.users ?? []).find((u) => u.id === userId);
  if (!user || !user.email) {
    return { ok: false, error: 'Affiliate user not found.', status: 404 };
  }

  let service;
  try {
    service = createServiceClient();
  } catch {
    return {
      ok: false,
      error:
        'SUPABASE_SERVICE_ROLE_KEY is required for password reset (server-only).',
      status: 503,
    };
  }

  const redirectTo = `${process.env.NEXT_PUBLIC_APP_URL ?? ''}/reset-password`;
  const { error } = await service.auth.resetPasswordForEmail(user.email, {
    redirectTo: redirectTo || undefined,
  });

  if (error) {
    return { ok: false, error: error.message, status: 400 };
  }

  const auditError = await writeAudit(
    actorId,
    'affiliate.password_reset',
    affiliateId,
    auditChangeMetadata(null, {
      user_id: userId,
      email: user.email,
      password_reset: 'requested',
    }),
  );
  if (auditError) {
    return {
      ok: false,
      error: 'Password reset requested but audit log failed.',
      status: 500,
    };
  }

  return { ok: true, value: { email: user.email } };
}

/**
 * Admin-assigned portal login. The password is sent only to Supabase Auth
 * and is never written to the audit log.
 */
async function createAffiliateLogin(input: {
  affiliateId: string;
  email: string;
  displayName: string | null;
  password: string;
  isActive: boolean;
}): Promise<ServiceResult<{ user_id: string }>> {
  let service;
  try {
    service = createServiceClient();
  } catch {
    return {
      ok: false,
      error: 'SUPABASE_SERVICE_ROLE_KEY is required to set an affiliate password.',
      status: 503,
    };
  }

  const { data: created, error: createError } = await service.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: {
      affiliate_id: input.affiliateId,
      display_name: input.displayName,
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
      role: 'affiliate',
      affiliate_id: input.affiliateId,
      email: input.email,
      display_name: input.displayName,
      is_active: input.isActive,
    },
    { onConflict: 'id' },
  );
  if (profileError) {
    await service.auth.admin.deleteUser(created.user.id);
    return { ok: false, error: 'The login was created but the profile could not be saved.', status: 500 };
  }

  return { ok: true, value: { user_id: created.user.id } };
}

export async function setAffiliateUserPassword(
  affiliateId: string,
  userId: string,
  input: unknown,
  actorId: string,
): Promise<ServiceResult<{ user_id: string }>> {
  const affiliate = await getAffiliate(affiliateId);
  if (!affiliate.ok) return affiliate;

  const data = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const parsed = validateAffiliateLoginPassword(data.password, data.password_confirm);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  const users = affiliate.value.users ?? [];
  const requestedId = userId.trim();
  const user =
    users.find((row) => row.id === requestedId) ?? (users.length === 1 && !requestedId ? users[0] : undefined);

  if (!user && users.length === 0) {
    const email = affiliate.value.company_email;
    if (!email) {
      return { ok: false, error: 'company_email is required when setting a login password.', status: 400 };
    }
    const created = await createAffiliateLogin({
      affiliateId,
      email,
      displayName: affiliate.value.primary_contact_name,
      password: parsed.password,
      isActive: affiliate.value.status === 'active',
    });
    if (!created.ok) return created;
    const auditError = await writeAudit(
      actorId,
      'affiliate.password_set',
      affiliateId,
      auditChangeMetadata(null, {
        user_id: created.value.user_id,
        email,
        password_changed: 'yes',
        portal_login: 'created',
      }),
    );
    if (auditError) {
      return { ok: false, error: 'Password updated but audit log failed.', status: 500 };
    }
    return { ok: true, value: { user_id: created.value.user_id } };
  }

  if (!user) return { ok: false, error: 'Affiliate user not found.', status: 404 };

  let service;
  try {
    service = createServiceClient();
  } catch {
    return {
      ok: false,
      error: 'SUPABASE_SERVICE_ROLE_KEY is required to set an affiliate password.',
      status: 503,
    };
  }

  const { error } = await service.auth.admin.updateUserById(user.id, { password: parsed.password });
  if (error) return { ok: false, error: error.message, status: 400 };

  const auditError = await writeAudit(
    actorId,
    'affiliate.password_set',
    affiliateId,
    auditChangeMetadata(null, {
      user_id: user.id,
      email: user.email,
      password_changed: 'yes',
    }),
  );
  if (auditError) {
    return { ok: false, error: 'Password updated but audit log failed.', status: 500 };
  }

  return { ok: true, value: { user_id: user.id } };
}
