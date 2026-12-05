import {
  auditChangeMetadata,
  generateIntegrationSecret,
  generateKeyId,
  hashIntegrationSecret,
  toPublicIntegrationKey,
  validateFieldMappingWrite,
  validateIntegrationWrite,
  validateStatusMappingWrite,
  type IntegrationKeyCreated,
  type IntegrationKeyPublic,
  type IntegrationRecord,
  type MappingConfig,
} from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { createServiceClient } from '@/lib/supabase/service';
import { encryptSecret } from './secret-crypto';
import {
  getAdminKeyRegistry,
  getIngestStore,
  getRuntimeIntegrationStore,
  listRuntimeIntegrations,
  type StoredAdminKey,
} from './runtime-store';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

async function writeAudit(
  actorId: string,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  try {
    const supabase = await createClient();
    await supabase.from('admin_audit_logs').insert({
      actor_id: actorId,
      action,
      resource_type: 'integration',
      resource_id: resourceId,
      metadata,
    });
  } catch {
    // Live DB may be unavailable in agent/CI; audit best-effort.
  }
}

function mapIntegrationRow(row: Record<string, unknown>): IntegrationRecord {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    slug: String(row.slug ?? ''),
    status: row.status as IntegrationRecord['status'],
    description: String(row.description ?? ''),
    ip_allowlist: Array.isArray(row.ip_allowlist)
      ? row.ip_allowlist.map((v) => String(v))
      : [],
    rate_limit_per_minute: Number(row.rate_limit_per_minute ?? 120),
    permissions: Array.isArray(row.permissions)
      ? row.permissions.map((v) => String(v))
      : [],
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

async function listIntegrationsFromDb(): Promise<IntegrationRecord[] | null> {
  if (!hasServiceRoleConfigured()) return null;
  try {
    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from('integrations')
      .select('*')
      .is('deleted_at', null)
      .order('name', { ascending: true });
    if (error || !data) return null;
    return (data as Record<string, unknown>[]).map(mapIntegrationRow);
  } catch {
    return null;
  }
}

async function findIntegration(
  id: string,
): Promise<IntegrationRecord | null> {
  if (hasServiceRoleConfigured()) {
    try {
      const fromDb = await getIngestStore().getIntegration(id);
      if (fromDb) return fromDb;
    } catch {
      // fall through
    }
  }
  return getRuntimeIntegrationStore().integrations.get(id) ?? null;
}

export async function listIntegrations(): Promise<ServiceResult<IntegrationRecord[]>> {
  const fromDb = await listIntegrationsFromDb();
  if (fromDb) return { ok: true, value: fromDb };
  return { ok: true, value: listRuntimeIntegrations() };
}

export async function getIntegration(
  id: string,
): Promise<ServiceResult<IntegrationRecord>> {
  const integration = await findIntegration(id);
  if (!integration) {
    return { ok: false, error: 'Integration not found.', status: 404 };
  }
  return { ok: true, value: integration };
}

export async function createIntegration(
  input: unknown,
  actorId: string,
): Promise<ServiceResult<IntegrationRecord>> {
  const parsed = validateIntegrationWrite(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  const store = getRuntimeIntegrationStore();
  for (const existing of store.integrations.values()) {
    if (existing.slug === parsed.value.slug) {
      return { ok: false, error: 'slug already exists.', status: 409 };
    }
  }

  if (hasServiceRoleConfigured()) {
    try {
      const supabase = createServiceClient();
      const { data: conflict } = await supabase
        .from('integrations')
        .select('id')
        .eq('slug', parsed.value.slug)
        .maybeSingle();
      if (conflict) {
        return { ok: false, error: 'slug already exists.', status: 409 };
      }
    } catch {
      // Continue; insert will surface the conflict.
    }
  }

  const now = store.nowIso();
  const record: IntegrationRecord = {
    id: store.newId(),
    ...parsed.value,
    created_at: now,
    updated_at: now,
  };

  if (hasServiceRoleConfigured()) {
    try {
      const supabase = createServiceClient();
      const { error } = await supabase.from('integrations').insert({
        id: record.id,
        name: record.name,
        slug: record.slug,
        status: record.status,
        description: record.description,
        ip_allowlist: record.ip_allowlist,
        rate_limit_per_minute: record.rate_limit_per_minute,
        permissions: record.permissions,
        created_at: record.created_at,
        updated_at: record.updated_at,
      });
      if (error) {
        if (/unique|duplicate/i.test(error.message)) {
          return { ok: false, error: 'slug already exists.', status: 409 };
        }
        return { ok: false, error: error.message, status: 500 };
      }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to persist integration.',
        status: 500,
      };
    }
  }

  store.integrations.set(record.id, record);
  await writeAudit(actorId, 'integration.create', record.id, auditChangeMetadata(null, {
    name: record.name,
    slug: record.slug,
    status: record.status,
    description: record.description,
    ip_allowlist: record.ip_allowlist,
    rate_limit_per_minute: record.rate_limit_per_minute,
    permissions: record.permissions,
  }));
  return { ok: true, value: record };
}

export async function updateIntegration(
  id: string,
  input: unknown,
  actorId: string,
): Promise<ServiceResult<IntegrationRecord>> {
  const current = await findIntegration(id);
  if (!current) {
    return { ok: false, error: 'Integration not found.', status: 404 };
  }
  const parsed = validateIntegrationWrite({ ...current, ...(input as object) });
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  const store = getRuntimeIntegrationStore();
  for (const existing of store.integrations.values()) {
    if (existing.id !== id && existing.slug === parsed.value.slug) {
      return { ok: false, error: 'slug already exists.', status: 409 };
    }
  }

  const updated: IntegrationRecord = {
    ...current,
    ...parsed.value,
    updated_at: store.nowIso(),
  };

  if (hasServiceRoleConfigured()) {
    try {
      const supabase = createServiceClient();
      const { error } = await supabase
        .from('integrations')
        .update({
          name: updated.name,
          slug: updated.slug,
          status: updated.status,
          description: updated.description,
          ip_allowlist: updated.ip_allowlist,
          rate_limit_per_minute: updated.rate_limit_per_minute,
          permissions: updated.permissions,
          updated_at: updated.updated_at,
        })
        .eq('id', id);
      if (error) {
        if (/unique|duplicate/i.test(error.message)) {
          return { ok: false, error: 'slug already exists.', status: 409 };
        }
        return { ok: false, error: error.message, status: 500 };
      }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to update integration.',
        status: 500,
      };
    }
  }

  store.integrations.set(id, updated);
  await writeAudit(actorId, 'integration.update', id, auditChangeMetadata(
    {
      name: current.name,
      slug: current.slug,
      status: current.status,
      description: current.description,
      ip_allowlist: current.ip_allowlist,
      rate_limit_per_minute: current.rate_limit_per_minute,
      permissions: current.permissions,
    },
    {
      name: updated.name,
      slug: updated.slug,
      status: updated.status,
      description: updated.description,
      ip_allowlist: updated.ip_allowlist,
      rate_limit_per_minute: updated.rate_limit_per_minute,
      permissions: updated.permissions,
    },
  ));
  return { ok: true, value: updated };
}

export async function createIntegrationKey(
  integrationId: string,
  label: string,
  actorId: string,
): Promise<ServiceResult<IntegrationKeyCreated>> {
  const integration = await findIntegration(integrationId);
  if (!integration) {
    return { ok: false, error: 'Integration not found.', status: 404 };
  }

  const store = getRuntimeIntegrationStore();
  const secret = generateIntegrationSecret();
  const keyId = generateKeyId();
  const now = store.nowIso();
  const secretEncrypted = encryptSecret(secret);
  const adminKey: StoredAdminKey = {
    id: store.newId(),
    integration_id: integrationId,
    key_id: keyId,
    secret,
    secret_encrypted: secretEncrypted,
    status: 'active',
    label: label.trim() || 'default',
    last_used_at: null,
    created_at: now,
    revoked_at: null,
  };

  if (hasServiceRoleConfigured()) {
    try {
      const supabase = createServiceClient();
      const { error } = await supabase.from('integration_api_keys').insert({
        id: adminKey.id,
        integration_id: integrationId,
        key_id: keyId,
        secret_hash: hashIntegrationSecret(secret),
        secret_encrypted: secretEncrypted,
        status: 'active',
        label: adminKey.label,
        last_used_at: null,
        created_at: now,
        revoked_at: null,
      });
      if (error) {
        return { ok: false, error: error.message, status: 500 };
      }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to persist API key.',
        status: 500,
      };
    }
  }

  store.keys.set(keyId, {
    key_id: keyId,
    integration_id: integrationId,
    secret,
    status: 'active',
  });
  getAdminKeyRegistry().set(adminKey.id, adminKey);

  await writeAudit(actorId, 'integration.key.create', integrationId, auditChangeMetadata(null, {
    key_id: keyId,
    label: adminKey.label,
    status: 'active',
  }));

  return {
    ok: true,
    value: {
      ...toPublicIntegrationKey(adminKey),
      secret,
    },
  };
}

export async function listIntegrationKeys(
  integrationId: string,
): Promise<ServiceResult<IntegrationKeyPublic[]>> {
  if (hasServiceRoleConfigured()) {
    try {
      const supabase = createServiceClient();
      const { data, error } = await supabase
        .from('integration_api_keys')
        .select(
          'id, integration_id, key_id, status, label, last_used_at, created_at, revoked_at',
        )
        .eq('integration_id', integrationId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false });
      if (!error && data) {
        return {
          ok: true,
          value: data.map((row) =>
            toPublicIntegrationKey({
              id: String(row.id),
              integration_id: String(row.integration_id),
              key_id: String(row.key_id),
              status: row.status as StoredAdminKey['status'],
              label: String(row.label ?? ''),
              last_used_at:
                row.last_used_at == null ? null : String(row.last_used_at),
              created_at: String(row.created_at),
              revoked_at: row.revoked_at == null ? null : String(row.revoked_at),
            }),
          ),
        };
      }
    } catch {
      // fall through to memory
    }
  }

  const keys = [...getAdminKeyRegistry().values()]
    .filter((k) => k.integration_id === integrationId)
    .map((k) => toPublicIntegrationKey(k));
  return { ok: true, value: keys };
}

export async function revokeIntegrationKey(
  integrationId: string,
  keyRowId: string,
  actorId: string,
): Promise<ServiceResult<IntegrationKeyPublic>> {
  const registry = getAdminKeyRegistry();
  let key = registry.get(keyRowId) ?? null;

  if ((!key || key.integration_id !== integrationId) && hasServiceRoleConfigured()) {
    try {
      const supabase = createServiceClient();
      const { data } = await supabase
        .from('integration_api_keys')
        .select(
          'id, integration_id, key_id, status, label, last_used_at, created_at, revoked_at, secret_encrypted',
        )
        .eq('id', keyRowId)
        .eq('integration_id', integrationId)
        .maybeSingle();
      if (data) {
        key = {
          id: String(data.id),
          integration_id: String(data.integration_id),
          key_id: String(data.key_id),
          secret: '',
          secret_encrypted: String(data.secret_encrypted ?? ''),
          status: data.status as StoredAdminKey['status'],
          label: String(data.label ?? ''),
          last_used_at:
            data.last_used_at == null ? null : String(data.last_used_at),
          created_at: String(data.created_at),
          revoked_at: data.revoked_at == null ? null : String(data.revoked_at),
        };
      }
    } catch {
      // fall through
    }
  }

  if (!key || key.integration_id !== integrationId) {
    return { ok: false, error: 'Key not found.', status: 404 };
  }

  const store = getRuntimeIntegrationStore();
  const now = store.nowIso();
  const revoked: StoredAdminKey = {
    ...key,
    status: 'revoked',
    revoked_at: now,
  };

  if (hasServiceRoleConfigured()) {
    try {
      const supabase = createServiceClient();
      const { error } = await supabase
        .from('integration_api_keys')
        .update({ status: 'revoked', revoked_at: now })
        .eq('id', keyRowId)
        .eq('integration_id', integrationId);
      if (error) {
        return { ok: false, error: error.message, status: 500 };
      }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to revoke API key.',
        status: 500,
      };
    }
  }

  registry.set(keyRowId, revoked);
  const material = store.keys.get(key.key_id);
  if (material) {
    store.keys.set(key.key_id, { ...material, status: 'revoked' });
  }
  await writeAudit(actorId, 'integration.key.revoke', integrationId, auditChangeMetadata(
    { key_id: key.key_id, status: key.status, label: key.label },
    { key_id: revoked.key_id, status: 'revoked', label: revoked.label },
  ));
  return { ok: true, value: toPublicIntegrationKey(revoked) };
}

export async function rotateIntegrationKey(
  integrationId: string,
  keyRowId: string,
  actorId: string,
): Promise<ServiceResult<IntegrationKeyCreated>> {
  const revoked = await revokeIntegrationKey(integrationId, keyRowId, actorId);
  if (!revoked.ok) return revoked;
  const created = await createIntegrationKey(
    integrationId,
    `rotated-from-${revoked.value.key_id}`,
    actorId,
  );
  if (created.ok) {
    await writeAudit(actorId, 'integration.key.rotate', integrationId, auditChangeMetadata(
      { key_id: revoked.value.key_id, status: 'active' },
      { key_id: created.value.key_id, status: 'active', label: created.value.label },
    ));
  }
  return created;
}

export async function upsertFieldMapping(
  integrationId: string,
  input: unknown,
  actorId: string,
): Promise<ServiceResult<{ mapping: {
  source_path: string;
  target_path: string;
  value_type: string;
  required: boolean;
  default_value: string | null;
} }>> {
  const integration = await findIntegration(integrationId);
  if (!integration) {
    return { ok: false, error: 'Integration not found.', status: 404 };
  }
  const parsed = validateFieldMappingWrite(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  const store = getRuntimeIntegrationStore();
  const current = store.mappings.get(integrationId) ?? {
    field_mappings: [],
    status_mappings: [],
  };
  const previousField = current.field_mappings.find(
    (item) => item.source_path === parsed.value.source_path && item.target_path === parsed.value.target_path,
  );
  const mappingId = store.newId();
  const next: MappingConfig = {
    ...current,
    field_mappings: [
      ...current.field_mappings.filter(
        (m) =>
          !(
            m.source_path === parsed.value.source_path &&
            m.target_path === parsed.value.target_path
          ),
      ),
      { id: mappingId, ...parsed.value },
    ],
  };

  if (hasServiceRoleConfigured()) {
    try {
      const supabase = createServiceClient();
      const { error } = await supabase.from('integration_field_mappings').upsert(
        {
          integration_id: integrationId,
          source_path: parsed.value.source_path,
          target_path: parsed.value.target_path,
          value_type: parsed.value.value_type,
          required: parsed.value.required,
          default_value: parsed.value.default_value,
        },
        { onConflict: 'integration_id,source_path,target_path' },
      );
      if (error) {
        return { ok: false, error: error.message, status: 500 };
      }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to persist mapping.',
        status: 500,
      };
    }
  }

  store.setMapping(integrationId, next);
  await writeAudit(actorId, 'integration.mapping.upsert', integrationId, auditChangeMetadata(
    previousField
      ? {
          source_path: previousField.source_path,
          target_path: previousField.target_path,
          value_type: previousField.value_type,
          required: previousField.required,
          default_value: previousField.default_value,
        }
      : null,
    parsed.value,
  ));
  return { ok: true, value: { mapping: parsed.value } };
}

export async function upsertStatusMapping(
  integrationId: string,
  input: unknown,
  actorId: string,
): Promise<ServiceResult<{ mapping: { source_status: string; target_status: string } }>> {
  const integration = await findIntegration(integrationId);
  if (!integration) {
    return { ok: false, error: 'Integration not found.', status: 404 };
  }
  const parsed = validateStatusMappingWrite(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };
  const store = getRuntimeIntegrationStore();
  const current = store.mappings.get(integrationId) ?? {
    field_mappings: [],
    status_mappings: [],
  };
  const previousStatus = current.status_mappings.find((item) => item.source_status === parsed.value.source_status);
  const next: MappingConfig = {
    ...current,
    status_mappings: [
      ...current.status_mappings.filter(
        (m) => m.source_status !== parsed.value.source_status,
      ),
      parsed.value,
    ],
  };

  if (hasServiceRoleConfigured()) {
    try {
      const supabase = createServiceClient();
      const { error } = await supabase.from('integration_status_mappings').upsert(
        {
          integration_id: integrationId,
          source_status: parsed.value.source_status,
          target_status: parsed.value.target_status,
        },
        { onConflict: 'integration_id,source_status' },
      );
      if (error) {
        return { ok: false, error: error.message, status: 500 };
      }
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error ? err.message : 'Failed to persist status mapping.',
        status: 500,
      };
    }
  }

  store.setMapping(integrationId, next);
  await writeAudit(actorId, 'integration.status_mapping.upsert', integrationId, auditChangeMetadata(
    previousStatus ?? null,
    parsed.value,
  ));
  return { ok: true, value: { mapping: parsed.value } };
}

export async function getMappingConfig(
  integrationId: string,
): Promise<ServiceResult<MappingConfig>> {
  const integration = await findIntegration(integrationId);
  if (!integration) {
    return { ok: false, error: 'Integration not found.', status: 404 };
  }
  return {
    ok: true,
    value: await getIngestStore().getMappingConfig(integrationId),
  };
}

export async function listRequestLogs(options?: {
  integrationId?: string;
  q?: string;
  limit?: number;
}): Promise<
  ServiceResult<
    Array<{
      id: string;
      integration_id: string;
      request_id: string;
      method: string;
      path: string;
      status_code: number;
      outcome: string;
      error_code: string | null;
      duration_ms: number;
      received_at: string;
    }>
  >
> {
  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);

  if (hasServiceRoleConfigured()) {
    try {
      const supabase = createServiceClient();
      let query = supabase
        .from('integration_request_logs')
        .select(
          'id, integration_id, request_id, method, path, status_code, outcome, error_code, duration_ms, received_at',
        )
        .is('deleted_at', null)
        .order('received_at', { ascending: false })
        .limit(limit);
      if (options?.integrationId) {
        query = query.eq('integration_id', options.integrationId);
      }
      const { data, error } = await query;
      if (!error && data) {
        let logs = data.map((row) => ({
          id: String(row.id),
          integration_id: String(row.integration_id),
          request_id: String(row.request_id),
          method: String(row.method),
          path: String(row.path),
          status_code: Number(row.status_code),
          outcome: String(row.outcome),
          error_code: row.error_code == null ? null : String(row.error_code),
          duration_ms: Number(row.duration_ms ?? 0),
          received_at: String(row.received_at),
        }));
        if (options?.q) {
          const q = options.q.toLowerCase();
          logs = logs.filter(
            (l) =>
              l.request_id.toLowerCase().includes(q) ||
              l.path.toLowerCase().includes(q) ||
              (l.error_code ?? '').toLowerCase().includes(q),
          );
        }
        return { ok: true, value: logs };
      }
    } catch {
      // fall through to memory
    }
  }

  const store = getRuntimeIntegrationStore();
  let logs = [...store.requestLogs].sort((a, b) =>
    b.received_at.localeCompare(a.received_at),
  );
  if (options?.integrationId) {
    logs = logs.filter((l) => l.integration_id === options.integrationId);
  }
  if (options?.q) {
    const q = options.q.toLowerCase();
    logs = logs.filter(
      (l) =>
        l.request_id.toLowerCase().includes(q) ||
        l.path.toLowerCase().includes(q) ||
        (l.error_code ?? '').toLowerCase().includes(q),
    );
  }
  return {
    ok: true,
    value: logs.slice(0, limit).map((l) => ({
      id: l.id,
      integration_id: l.integration_id,
      request_id: l.request_id,
      method: l.method,
      path: l.path,
      status_code: l.status_code,
      outcome: l.outcome,
      error_code: l.error_code,
      duration_ms: l.duration_ms,
      received_at: l.received_at,
    })),
  };
}
