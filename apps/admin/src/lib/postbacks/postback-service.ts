import {
  auditChangeMetadata,
  planPostbackDispatch,
  redactPostbackConfig,
  validatePostbackConfigWrite,
  type PostbackConfig,
  type PostbackEvent,
  type PostbackLog,
  type PostbackMacroContext,
} from '@affluxa/shared';
import { affiliateIsHidden, affiliateListGate, assertAffiliateVisible, resolvePartnerScope } from '@/lib/affiliates/partner-scope';
import { anyCampaignHiddenFromActor } from '@/lib/campaigns/campaign-host-scope';
import { createClient } from '@/lib/supabase/server';
import {
  getPostbackConfigStore,
  getPostbackLogs,
} from '@/lib/leads/lead-runtime-store';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import {
  dbFindPostbackLogByIdempotency,
  dbGetPostbackConfig,
  dbHasSuccessfulPostback,
  dbInsertPostbackLog,
  dbListPostbackConfigs,
  dbListPostbackLogs,
  dbUpsertPostbackConfig,
  type StoredPostback,
} from './supabase-postback-repository';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
      resource_type: 'postback',
      resource_id: resourceId,
      metadata,
    });
  } catch {
    // best-effort
  }
}

function toPublic(config: StoredPostback): PostbackConfig {
  const { secret_value: _s, ...rest } = config;
  return {
    ...rest,
    has_secret: Boolean(config.secret_value || config.has_secret),
  };
}

async function resolveConfig(id: string): Promise<StoredPostback | null> {
  const memory = getPostbackConfigStore().get(id);
  if (memory) return memory;
  if (hasServiceRoleConfigured()) {
    const live = await dbGetPostbackConfig(id);
    if (live) {
      getPostbackConfigStore().set(live.id, live);
      return live;
    }
  }
  return null;
}

export async function listPostbackConfigs(options?: {
  affiliate_id?: string;
}): Promise<ServiceResult<PostbackConfig[]>> {
  if (options?.affiliate_id && !UUID_RE.test(options.affiliate_id)) {
    return { ok: false, error: 'affiliate_id must be a valid UUID.', status: 400 };
  }
  const gate = affiliateListGate(await resolvePartnerScope(), options?.affiliate_id);
  if (gate.kind === 'empty') return { ok: true, value: [] };
  const affiliateFilter = gate.kind === 'eq' ? gate.id : undefined;
  if (hasServiceRoleConfigured()) {
    const fromDb = await dbListPostbackConfigs({
      affiliate_id: affiliateFilter,
    });
    if (fromDb) {
      const rows = gate.kind === 'in' ? fromDb.filter((row) => gate.ids.includes(row.affiliate_id)) : fromDb;
      return {
        ok: true,
        value: rows.map(toPublic).sort((a, b) => a.name.localeCompare(b.name)),
      };
    }
  }
  let rows = [...getPostbackConfigStore().values()];
  if (gate.kind === 'eq') rows = rows.filter((row) => row.affiliate_id === gate.id);
  else if (gate.kind === 'in') rows = rows.filter((row) => gate.ids.includes(row.affiliate_id));
  return {
    ok: true,
    value: rows.map(toPublic).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function createPostbackConfig(
  input: unknown,
  actorId: string,
): Promise<ServiceResult<PostbackConfig>> {
  const parsed = validatePostbackConfigWrite(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };
  const hidden = await assertAffiliateVisible(parsed.value.affiliate_id);
  if (hidden) return { ok: false, error: hidden, status: 404 };
  if (await anyCampaignHiddenFromActor([parsed.value.campaign_id])) {
    return { ok: false, error: 'Campaign not found.', status: 404 };
  }

  const now = new Date().toISOString();
  const record: StoredPostback = {
    id: crypto.randomUUID(),
    affiliate_id: parsed.value.affiliate_id,
    campaign_id: parsed.value.campaign_id,
    name: parsed.value.name,
    status: parsed.value.status,
    url_template: parsed.value.url_template,
    fire_on: parsed.value.fire_on,
    fire_on_status: parsed.value.fire_on_status,
    http_method: parsed.value.http_method,
    secret_header_name: parsed.value.secret_header_name,
    has_secret: Boolean(parsed.value.secret_value),
    secret_value: parsed.value.secret_value,
    created_at: now,
    updated_at: now,
  };

  if (hasServiceRoleConfigured()) {
    const persisted = await dbUpsertPostbackConfig(record);
    if (!persisted.ok) {
      return { ok: false, error: persisted.error, status: 500 };
    }
  }
  getPostbackConfigStore().set(record.id, record);
  await writeAudit(
    actorId,
    'postback.create',
    record.id,
    auditChangeMetadata(null, {
      name: record.name,
      affiliate_id: record.affiliate_id,
      status: record.status,
      url_template: record.url_template,
      fire_on: record.fire_on,
      fire_on_status: record.fire_on_status,
      http_method: record.http_method,
      has_secret: record.has_secret,
    }),
  );
  return { ok: true, value: toPublic(record) };
}

export async function updatePostbackConfig(
  id: string,
  input: unknown,
  actorId: string,
): Promise<ServiceResult<PostbackConfig>> {
  if (!UUID_RE.test(id)) {
    return { ok: false, error: 'Postback not found.', status: 404 };
  }
  const current = await resolveConfig(id);
  if (!current || (await affiliateIsHidden(current.affiliate_id))) {
    return { ok: false, error: 'Postback not found.', status: 404 };
  }

  const merged = {
    ...current,
    ...(input as object),
    affiliate_id: current.affiliate_id,
    secret_value:
      input &&
      typeof input === 'object' &&
      'secret_value' in (input as object) &&
      (input as { secret_value?: unknown }).secret_value != null &&
      String((input as { secret_value?: unknown }).secret_value).trim() !== ''
        ? String((input as { secret_value: unknown }).secret_value)
        : current.secret_value ?? null,
  };
  const parsed = validatePostbackConfigWrite(merged);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };
  if (await anyCampaignHiddenFromActor([parsed.value.campaign_id])) {
    return { ok: false, error: 'Campaign not found.', status: 404 };
  }

  const updated: StoredPostback = {
    ...current,
    ...parsed.value,
    id: current.id,
    has_secret: Boolean(parsed.value.secret_value),
    secret_value: parsed.value.secret_value,
    created_at: current.created_at,
    updated_at: new Date().toISOString(),
  };

  if (hasServiceRoleConfigured()) {
    const persisted = await dbUpsertPostbackConfig(updated);
    if (!persisted.ok) {
      return { ok: false, error: persisted.error, status: 500 };
    }
  }
  getPostbackConfigStore().set(id, updated);
  await writeAudit(
    actorId,
    'postback.update',
    id,
    auditChangeMetadata(
      {
        name: current.name,
        status: current.status,
        url_template: current.url_template,
        fire_on: current.fire_on,
        fire_on_status: current.fire_on_status,
        http_method: current.http_method,
        has_secret: current.has_secret,
      },
      {
        name: updated.name,
        status: updated.status,
        url_template: updated.url_template,
        fire_on: updated.fire_on,
        fire_on_status: updated.fire_on_status,
        http_method: updated.http_method,
        has_secret: updated.has_secret,
      },
    ),
  );
  return { ok: true, value: toPublic(updated) };
}

export async function listPostbackLogs(options?: {
  affiliate_id?: string;
  /** Optional: only attempts for one config (must be a UUID). */
  postback_config_id?: string;
  /** Exact CRM lead id. */
  external_lead_id?: string;
  q?: string;
  outcome?: string;
}): Promise<ServiceResult<PostbackLog[]>> {
  if (options?.affiliate_id && !UUID_RE.test(options.affiliate_id)) {
    return { ok: false, error: 'affiliate_id must be a valid UUID.', status: 400 };
  }
  if (options?.postback_config_id && !UUID_RE.test(options.postback_config_id)) {
    return { ok: false, error: 'postback_config_id must be a valid UUID.', status: 400 };
  }
  const externalLeadId = options?.external_lead_id?.trim() || undefined;
  if (externalLeadId && externalLeadId.length > 200) {
    return { ok: false, error: 'external_lead_id is too long.', status: 400 };
  }
  const gate = affiliateListGate(await resolvePartnerScope(), options?.affiliate_id);
  if (gate.kind === 'empty') return { ok: true, value: [] };
  const affiliateFilter = gate.kind === 'eq' ? gate.id : undefined;
  if (hasServiceRoleConfigured()) {
    const fromDb = await dbListPostbackLogs({
      affiliate_id: affiliateFilter,
      postback_config_id: options?.postback_config_id,
      external_lead_id: externalLeadId,
      outcome: options?.outcome,
      q: options?.q,
    });
    if (fromDb) {
      const rows = gate.kind === 'in' ? fromDb.filter((row) => gate.ids.includes(row.affiliate_id)) : fromDb;
      return { ok: true, value: rows };
    }
  }
  let rows = [...getPostbackLogs()].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
  );
  if (gate.kind === 'eq') rows = rows.filter((row) => row.affiliate_id === gate.id);
  else if (gate.kind === 'in') rows = rows.filter((row) => gate.ids.includes(row.affiliate_id));
  if (options?.postback_config_id) {
    rows = rows.filter((row) => row.postback_config_id === options.postback_config_id);
  }
  if (externalLeadId) {
    rows = rows.filter((row) => row.external_lead_id === externalLeadId);
  }
  if (options?.outcome) {
    rows = rows.filter((row) => row.outcome === options.outcome);
  }
  if (options?.q) {
    const q = options.q.trim().toLowerCase();
    rows = rows.filter((row) =>
      [row.event_id, row.external_lead_id, row.request_url_redacted, row.idempotency_key]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }
  return { ok: true, value: rows };
}

/**
 * Dispatch a postback attempt. Network I/O is injectable for tests;
 * default uses fetch. Retries are idempotent via unique attempt keys and
 * success short-circuit.
 */
export async function dispatchPostback(input: {
  postback_config_id: string;
  event_type: PostbackEvent;
  event_id: string;
  external_lead_id?: string | null;
  context: PostbackMacroContext;
  attempt?: number;
  fetchImpl?: typeof fetch;
}): Promise<ServiceResult<PostbackLog>> {
  const config = await resolveConfig(input.postback_config_id);
  if (!config) {
    return { ok: false, error: 'Postback config not found.', status: 404 };
  }

  const attempt = input.attempt ?? 1;
  const leadStatus = input.context.status?.trim() || null;
  const memoryLogs = getPostbackLogs();
  let alreadySucceeded = memoryLogs.some(
    (log) =>
      log.postback_config_id === config.id &&
      log.event_id === input.event_id &&
      log.outcome === 'success',
  );
  if (!alreadySucceeded && hasServiceRoleConfigured()) {
    alreadySucceeded = await dbHasSuccessfulPostback(config.id, input.event_id);
  }

  const plan = planPostbackDispatch({
    config,
    event_type: input.event_type,
    event_id: input.event_id,
    attempt,
    context: input.context,
    already_succeeded: alreadySucceeded,
  });

  if (hasServiceRoleConfigured()) {
    const existing = await dbFindPostbackLogByIdempotency(plan.idempotency_key);
    if (existing) return { ok: true, value: existing };
  } else if (memoryLogs.some((log) => log.idempotency_key === plan.idempotency_key)) {
    const existing = memoryLogs.find(
      (log) => log.idempotency_key === plan.idempotency_key,
    )!;
    return { ok: true, value: existing };
  }

  const pushLog = async (log: PostbackLog): Promise<ServiceResult<PostbackLog>> => {
    if (hasServiceRoleConfigured()) {
      const persisted = await dbInsertPostbackLog(log);
      if (!persisted.ok) {
        return { ok: false, error: persisted.error, status: 500 };
      }
      const raced = await dbFindPostbackLogByIdempotency(log.idempotency_key);
      return { ok: true, value: raced ?? log };
    }
    memoryLogs.unshift(log);
    return { ok: true, value: log };
  };

  if (!plan.should_fire) {
    const skipped: PostbackLog = {
      id: crypto.randomUUID(),
      postback_config_id: config.id,
      affiliate_id: config.affiliate_id,
      event_id: input.event_id,
      event_type: input.event_type,
      lead_status: leadStatus,
      external_lead_id: input.external_lead_id ?? null,
      attempt,
      idempotency_key: plan.idempotency_key,
      request_url_redacted: plan.request_url_redacted || '[skipped]',
      request_method: config.http_method,
      response_status: null,
      response_body_redacted: null,
      latency_ms: 0,
      outcome: plan.reason === 'duplicate' ? 'duplicate' : 'skipped',
      error_message: plan.reason ?? null,
      created_at: new Date().toISOString(),
    };
    return pushLog(skipped);
  }

  const started = Date.now();
  const fetcher = input.fetchImpl ?? fetch;
  const headers: Record<string, string> = {};
  if (config.secret_header_name && config.secret_value) {
    headers[config.secret_header_name] = config.secret_value;
  }

  try {
    const response = await fetcher(plan.request_url, {
      method: config.http_method,
      headers,
      // Prevent open-redirect SSRF after macro render (ADR-022).
      redirect: 'error',
    });
    const bodyText = (await response.text()).slice(0, 500);
    const latency_ms = Date.now() - started;
    const success = response.status >= 200 && response.status < 300;
    const log: PostbackLog = {
      id: crypto.randomUUID(),
      postback_config_id: config.id,
      affiliate_id: config.affiliate_id,
      event_id: input.event_id,
      event_type: input.event_type,
      lead_status: leadStatus,
      external_lead_id: input.external_lead_id ?? null,
      attempt,
      idempotency_key: plan.idempotency_key,
      request_url_redacted: plan.request_url_redacted,
      request_method: config.http_method,
      response_status: response.status,
      response_body_redacted: bodyText.replace(/secret|token|password/gi, '[REDACTED]'),
      latency_ms,
      outcome: success ? 'success' : 'failed',
      error_message: success ? null : `HTTP ${response.status}`,
      created_at: new Date().toISOString(),
    };
    return pushLog(log);
  } catch (error) {
    const log: PostbackLog = {
      id: crypto.randomUUID(),
      postback_config_id: config.id,
      affiliate_id: config.affiliate_id,
      event_id: input.event_id,
      event_type: input.event_type,
      lead_status: leadStatus,
      external_lead_id: input.external_lead_id ?? null,
      attempt,
      idempotency_key: plan.idempotency_key,
      request_url_redacted: plan.request_url_redacted,
      request_method: config.http_method,
      response_status: null,
      response_body_redacted: null,
      latency_ms: Date.now() - started,
      outcome: 'failed',
      error_message: error instanceof Error ? error.message : 'dispatch failed',
      created_at: new Date().toISOString(),
    };
    return pushLog(log);
  }
}

export function publicPostbackConfig(config: StoredPostback): PostbackConfig {
  return redactPostbackConfig(toPublic(config)) as PostbackConfig;
}
