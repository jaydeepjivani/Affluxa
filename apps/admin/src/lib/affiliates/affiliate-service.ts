import {
  sanitizeAffiliateSearch,
  validateAffiliateInvite,
  validateAffiliateWrite,
  type AffiliateAdminRecord,
  type AffiliateUserSummary,
} from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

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

function mergeAdminRecord(
  row: Record<string, unknown>,
  notes: string,
  users: AffiliateUserSummary[] = [],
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
    internal_notes: notes,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    users,
  };
}

export async function listAffiliates(options?: {
  status?: string;
  q?: string;
}): Promise<ServiceResult<AffiliateAdminRecord[]>> {
  const supabase = await createClient();
  let query = supabase
    .from('affiliate_companies')
    .select(
      'id, name, legal_name, company_email, company_address, primary_contact_name, status, external_affiliate_id, created_at, updated_at',
    )
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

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
  const [notes, users] = await Promise.all([
    loadNotesMap(ids),
    loadUsersForAffiliates(ids),
  ]);

  return {
    ok: true,
    value: (data ?? []).map((row) =>
      mergeAdminRecord(
        row as Record<string, unknown>,
        notes.get(row.id) ?? '',
        users.get(row.id) ?? [],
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
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('affiliate_companies')
    .select(
      'id, name, legal_name, company_email, company_address, primary_contact_name, status, external_affiliate_id, created_at, updated_at',
    )
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) {
    return { ok: false, error: 'Failed to load affiliate.', status: 500 };
  }
  if (!data) {
    return { ok: false, error: 'Affiliate not found.', status: 404 };
  }

  const [notes, users] = await Promise.all([
    loadNotesMap([id]),
    loadUsersForAffiliates([id]),
  ]);

  return {
    ok: true,
    value: mergeAdminRecord(
      data as Record<string, unknown>,
      notes.get(id) ?? '',
      users.get(id) ?? [],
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

  const supabase = await createClient();
  const { internal_notes, ...company } = parsed.value;
  const { data, error } = await supabase
    .from('affiliate_companies')
    .insert(company)
    .select(
      'id, name, legal_name, company_email, company_address, primary_contact_name, status, external_affiliate_id, created_at, updated_at',
    )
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

  const auditError = await writeAudit(actorId, 'affiliate.create', data.id, {
    status: data.status,
    name: data.name,
  });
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

  const supabase = await createClient();
  const { internal_notes, ...company } = parsed.value;
  const { data, error } = await supabase
    .from('affiliate_companies')
    .update(company)
    .eq('id', id)
    .select(
      'id, name, legal_name, company_email, company_address, primary_contact_name, status, external_affiliate_id, created_at, updated_at',
    )
    .maybeSingle();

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

  const auditError = await writeAudit(actorId, 'affiliate.update', id, {
    status: data.status,
    name: data.name,
  });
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

  const auditError = await writeAudit(actorId, 'affiliate.status_change', id, {
    from: existing.value.status,
    to: nextStatus,
  });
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

  const auditError = await writeAudit(actorId, 'affiliate.invite', affiliateId, {
    email: parsed.value.email,
    user_id: invited.user.id,
  });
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
    {
      user_id: userId,
      email: user.email,
    },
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
