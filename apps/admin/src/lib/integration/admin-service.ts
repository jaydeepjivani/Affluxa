import {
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
import { encryptSecret } from './secret-crypto';
import {
  getAdminKeyRegistry,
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

export async function listIntegrations(): Promise<ServiceResult<IntegrationRecord[]>> {
  return { ok: true, value: listRuntimeIntegrations() };
}

export async function getIntegration(
  id: string,
): Promise<ServiceResult<IntegrationRecord>> {
  const store = getRuntimeIntegrationStore();
  const integration = store.integrations.get(id);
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

  const now = store.nowIso();
  const record: IntegrationRecord = {
    id: store.newId(),
    ...parsed.value,
    created_at: now,
    updated_at: now,
  };
  store.integrations.set(record.id, record);
  await writeAudit(actorId, 'integration.create', record.id, {
    slug: record.slug,
  });
  return { ok: true, value: record };
}

export async function updateIntegration(
  id: string,
  input: unknown,
  actorId: string,
): Promise<ServiceResult<IntegrationRecord>> {
  const store = getRuntimeIntegrationStore();
  const current = store.integrations.get(id);
  if (!current) {
    return { ok: false, error: 'Integration not found.', status: 404 };
  }
  const parsed = validateIntegrationWrite({ ...current, ...(input as object) });
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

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
  store.integrations.set(id, updated);
  await writeAudit(actorId, 'integration.update', id, {
    keys: Object.keys(parsed.value),
  });
  return { ok: true, value: updated };
}

export async function createIntegrationKey(
  integrationId: string,
  label: string,
  actorId: string,
): Promise<ServiceResult<IntegrationKeyCreated>> {
  const store = getRuntimeIntegrationStore();
  const integration = store.integrations.get(integrationId);
  if (!integration) {
    return { ok: false, error: 'Integration not found.', status: 404 };
  }

  const secret = generateIntegrationSecret();
  const keyId = generateKeyId();
  const now = store.nowIso();
  const adminKey: StoredAdminKey = {
    id: store.newId(),
    integration_id: integrationId,
    key_id: keyId,
    secret,
    secret_encrypted: encryptSecret(secret),
    status: 'active',
    label: label.trim() || 'default',
    last_used_at: null,
    created_at: now,
    revoked_at: null,
  };

  store.keys.set(keyId, {
    key_id: keyId,
    integration_id: integrationId,
    secret,
    status: 'active',
  });
  getAdminKeyRegistry().set(adminKey.id, adminKey);

  await writeAudit(actorId, 'integration.key.create', integrationId, {
    key_id: keyId,
    secret_hash_prefix: hashIntegrationSecret(secret).slice(0, 8),
  });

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
  const key = registry.get(keyRowId);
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
  registry.set(keyRowId, revoked);
  const material = store.keys.get(key.key_id);
  if (material) {
    store.keys.set(key.key_id, { ...material, status: 'revoked' });
  }
  await writeAudit(actorId, 'integration.key.revoke', integrationId, {
    key_id: key.key_id,
  });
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
    await writeAudit(actorId, 'integration.key.rotate', integrationId, {
      old_key_id: revoked.value.key_id,
      new_key_id: created.value.key_id,
    });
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
  const store = getRuntimeIntegrationStore();
  if (!store.integrations.has(integrationId)) {
    return { ok: false, error: 'Integration not found.', status: 404 };
  }
  const parsed = validateFieldMappingWrite(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  const current = store.mappings.get(integrationId) ?? {
    field_mappings: [],
    status_mappings: [],
  };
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
      { id: store.newId(), ...parsed.value },
    ],
  };
  store.setMapping(integrationId, next);
  await writeAudit(actorId, 'integration.mapping.upsert', integrationId, {
    target_path: parsed.value.target_path,
  });
  return { ok: true, value: { mapping: parsed.value } };
}

export async function upsertStatusMapping(
  integrationId: string,
  input: unknown,
  actorId: string,
): Promise<ServiceResult<{ mapping: { source_status: string; target_status: string } }>> {
  const store = getRuntimeIntegrationStore();
  if (!store.integrations.has(integrationId)) {
    return { ok: false, error: 'Integration not found.', status: 404 };
  }
  const parsed = validateStatusMappingWrite(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };
  const current = store.mappings.get(integrationId) ?? {
    field_mappings: [],
    status_mappings: [],
  };
  const next: MappingConfig = {
    ...current,
    status_mappings: [
      ...current.status_mappings.filter(
        (m) => m.source_status !== parsed.value.source_status,
      ),
      parsed.value,
    ],
  };
  store.setMapping(integrationId, next);
  await writeAudit(actorId, 'integration.status_mapping.upsert', integrationId, {
    source_status: parsed.value.source_status,
  });
  return { ok: true, value: { mapping: parsed.value } };
}

export async function getMappingConfig(
  integrationId: string,
): Promise<ServiceResult<MappingConfig>> {
  const store = getRuntimeIntegrationStore();
  if (!store.integrations.has(integrationId)) {
    return { ok: false, error: 'Integration not found.', status: 404 };
  }
  return {
    ok: true,
    value: await store.getMappingConfig(integrationId),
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
  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);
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
