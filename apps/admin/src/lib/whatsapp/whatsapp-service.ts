import {
  auditChangeMetadata,
  createGreenApiClient,
  extractWebhookSecret,
  hashWebhookSecret,
  processNotificationQueueItem,
  redactForIntegrationLog,
  toWhatsAppSettingsPublic,
  validateNotificationRuleWrite,
  validateNotificationTemplateWrite,
  validateWhatsAppSettingsWrite,
  verifyGreenApiWebhookSecret,
  type AffiliateNotificationSettings,
  type GreenApiClient,
  type NotificationRule,
  type NotificationTemplate,
  type WhatsAppSettingsPublic,
} from '@affluxa/shared';
import { affiliateListGate, assertAffiliateVisible, resolvePartnerScope, retainAffiliateRows } from '@/lib/affiliates/partner-scope';
import { anyCampaignHiddenFromActor } from '@/lib/campaigns/campaign-host-scope';
import { createClient } from '@/lib/supabase/server';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { encryptSecret, decryptSecret } from '@/lib/integration/secret-crypto';
import { getWhatsAppRuntimeStore } from './runtime-store';
import {
  dbAppendNotificationLog,
  dbApplyProviderCallback,
  dbClaimQueueBatch,
  dbGetAffiliatePreference,
  dbGetWhatsAppSettings,
  dbListQueue,
  dbListRules,
  dbListTemplates,
  dbSearchNotificationLogs,
  dbUpdateQueueItem,
  dbUpsertAffiliatePreference,
  dbUpsertRule,
  dbUpsertTemplate,
  dbUpsertWhatsAppSettings,
} from './supabase-whatsapp-repository';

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
      resource_type: 'whatsapp',
      resource_id: resourceId,
      metadata,
    });
  } catch {
    // Live DB may be unavailable in agent/CI; audit best-effort.
  }
}

export async function getWhatsAppSettings(): Promise<
  ServiceResult<WhatsAppSettingsPublic>
> {
  if (hasServiceRoleConfigured()) {
    const live = await dbGetWhatsAppSettings();
    if (live) {
      const store = getWhatsAppRuntimeStore();
      store.settings = live;
      return { ok: true, value: toWhatsAppSettingsPublic(live) };
    }
  }
  const store = getWhatsAppRuntimeStore();
  const row = store.ensureSettings();
  return { ok: true, value: toWhatsAppSettingsPublic(row) };
}

export async function updateWhatsAppSettings(
  input: unknown,
  actorId: string,
): Promise<ServiceResult<WhatsAppSettingsPublic>> {
  const parsed = validateWhatsAppSettingsWrite(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  const store = getWhatsAppRuntimeStore();
  const current = store.ensureSettings();
  const now = store.nowIso();

  let token_encrypted = current.token_encrypted;
  let token_last4 = current.token_last4;
  if (parsed.value.api_token) {
    token_encrypted = encryptSecret(parsed.value.api_token);
    token_last4 = parsed.value.api_token.slice(-4);
  }

  let webhook_secret_hash = current.webhook_secret_hash;
  if (parsed.value.webhook_secret) {
    webhook_secret_hash = hashWebhookSecret(parsed.value.webhook_secret);
  }

  store.settings = {
    ...current,
    instance_id: parsed.value.instance_id,
    api_url: parsed.value.api_url,
    token_encrypted,
    token_last4,
    webhook_secret_hash,
    is_enabled: parsed.value.is_enabled,
    updated_at: now,
  };

  if (hasServiceRoleConfigured()) {
    const persisted = await dbUpsertWhatsAppSettings(store.settings);
    if (!persisted.ok) {
      return { ok: false, error: persisted.error, status: 500 };
    }
  }

  await writeAudit(actorId, 'whatsapp.settings.update', store.settings.id, auditChangeMetadata(
    {
      instance_id: current.instance_id,
      api_url: current.api_url,
      is_enabled: current.is_enabled,
      last4: current.token_last4,
    },
    {
      instance_id: store.settings.instance_id,
      api_url: store.settings.api_url,
      is_enabled: store.settings.is_enabled,
      last4: store.settings.token_last4,
      ...(parsed.value.api_token ? { token_rotated: 'yes' } : {}),
      ...(parsed.value.webhook_secret ? { webhook_rotated: 'yes' } : {}),
    },
  ));

  return { ok: true, value: toWhatsAppSettingsPublic(store.settings) };
}

export async function testWhatsAppConnection(
  actorId: string,
): Promise<
  ServiceResult<{ connection_status: string; error?: string }>
> {
  const store = getWhatsAppRuntimeStore();
  const settings = store.ensureSettings();
  if (!settings.token_encrypted || !settings.instance_id) {
    return {
      ok: false,
      error: 'Instance ID and API token are required before testing.',
      status: 400,
    };
  }

  let token: string;
  try {
    token = decryptSecret(settings.token_encrypted);
  } catch {
    return { ok: false, error: 'Stored token could not be decrypted.', status: 500 };
  }

  const client = createGreenApiClient({
    apiUrl: settings.api_url,
    instanceId: settings.instance_id,
    apiToken: token,
  });
  const result = await client.testConnection();
  const now = store.nowIso();
  store.settings = {
    ...settings,
    connection_status: result.ok ? 'connected' : result.status,
    last_tested_at: now,
    last_error_redacted: result.ok ? null : result.error,
    updated_at: now,
  };
  if (hasServiceRoleConfigured()) {
    await dbUpsertWhatsAppSettings(store.settings);
  }
  await writeAudit(actorId, 'whatsapp.connection_test', settings.id, auditChangeMetadata(
    { connection_status: settings.connection_status },
    { connection_status: result.ok ? 'connected' : result.status, ok: result.ok ? 'yes' : 'no' },
  ));

  if (!result.ok) {
    return {
      ok: true,
      value: { connection_status: result.status, error: result.error },
    };
  }
  return { ok: true, value: { connection_status: 'connected' } };
}

export async function listTemplates(): Promise<
  ServiceResult<NotificationTemplate[]>
> {
  if (hasServiceRoleConfigured()) {
    const rows = await dbListTemplates();
    if (rows.length) {
      const store = getWhatsAppRuntimeStore();
      for (const row of rows) store.templates.set(row.id, row);
      return { ok: true, value: rows };
    }
  }
  const store = getWhatsAppRuntimeStore();
  return { ok: true, value: [...store.templates.values()] };
}

export async function upsertTemplate(
  input: unknown,
  actorId: string,
  templateId?: string,
): Promise<ServiceResult<NotificationTemplate>> {
  const parsed = validateNotificationTemplateWrite(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };
  const store = getWhatsAppRuntimeStore();
  const now = store.nowIso();

  if (templateId) {
    const current = store.templates.get(templateId);
    if (!current) {
      return { ok: false, error: 'Template not found.', status: 404 };
    }
    const version = current.version + 1;
    const updated: NotificationTemplate = {
      ...current,
      name: parsed.value.name,
      event_type: parsed.value.event_type,
      body: parsed.value.body,
      status: parsed.value.status,
      version,
      updated_at: now,
    };
    store.templates.set(templateId, updated);
    store.templateVersions.push({
      id: store.newId(),
      template_id: templateId,
      version,
      body: parsed.value.body,
      status: parsed.value.status,
      changed_by: actorId,
      change_note: parsed.value.change_note ?? null,
      created_at: now,
    });
    if (hasServiceRoleConfigured()) {
      const persisted = await dbUpsertTemplate(updated);
      if (!persisted.ok) {
        return { ok: false, error: persisted.error, status: 500 };
      }
    }
    await writeAudit(actorId, 'whatsapp.template.update', templateId, auditChangeMetadata(
      { name: current.name, event_type: current.event_type, body: current.body, status: current.status, version: current.version },
      { name: updated.name, event_type: updated.event_type, body: updated.body, status: updated.status, version: updated.version },
    ));
    return { ok: true, value: updated };
  }

  for (const existing of store.templates.values()) {
    if (existing.name === parsed.value.name) {
      return { ok: false, error: 'template name already exists.', status: 409 };
    }
  }

  const created: NotificationTemplate = {
    id: store.newId(),
    name: parsed.value.name,
    event_type: parsed.value.event_type,
    body: parsed.value.body,
    version: 1,
    status: parsed.value.status,
    created_by: actorId,
    created_at: now,
    updated_at: now,
  };
  store.templates.set(created.id, created);
  store.templateVersions.push({
    id: store.newId(),
    template_id: created.id,
    version: 1,
    body: created.body,
    status: created.status,
    changed_by: actorId,
    change_note: parsed.value.change_note ?? 'initial',
    created_at: now,
  });
  if (hasServiceRoleConfigured()) {
    const persisted = await dbUpsertTemplate(created);
    if (!persisted.ok) {
      return { ok: false, error: persisted.error, status: 500 };
    }
  }
  await writeAudit(actorId, 'whatsapp.template.create', created.id, auditChangeMetadata(null, {
    name: created.name,
    event_type: created.event_type,
    body: created.body,
    status: created.status,
    version: created.version,
  }));
  return { ok: true, value: created };
}

export async function listRules(): Promise<ServiceResult<NotificationRule[]>> {
  if (hasServiceRoleConfigured()) {
    const rows = await dbListRules();
    if (rows.length) {
      const store = getWhatsAppRuntimeStore();
      for (const row of rows) store.rules.set(row.id, row);
      return { ok: true, value: rows };
    }
  }
  const store = getWhatsAppRuntimeStore();
  return { ok: true, value: [...store.rules.values()] };
}

export async function upsertRule(
  input: unknown,
  actorId: string,
  ruleId?: string,
): Promise<ServiceResult<NotificationRule>> {
  const parsed = validateNotificationRuleWrite(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };
  if (await anyCampaignHiddenFromActor(parsed.value.campaign_ids)) {
    return { ok: false, error: 'Campaign not found.', status: 404 };
  }
  const store = getWhatsAppRuntimeStore();
  if (hasServiceRoleConfigured() && !store.templates.has(parsed.value.template_id)) {
    const templates = await dbListTemplates();
    for (const row of templates) store.templates.set(row.id, row);
  }
  if (!store.templates.has(parsed.value.template_id)) {
    return { ok: false, error: 'template_id not found.', status: 400 };
  }
  const now = store.nowIso();

  if (ruleId) {
    const current = store.rules.get(ruleId);
    if (!current) return { ok: false, error: 'Rule not found.', status: 404 };
    const updated: NotificationRule = {
      ...current,
      ...parsed.value,
      updated_at: now,
    };
    store.rules.set(ruleId, updated);
    if (hasServiceRoleConfigured()) {
      const persisted = await dbUpsertRule(updated);
      if (!persisted.ok) {
        return { ok: false, error: persisted.error, status: 500 };
      }
    }
    await writeAudit(actorId, 'whatsapp.rule.update', ruleId, auditChangeMetadata(current, updated));
    return { ok: true, value: updated };
  }

  const created: NotificationRule = {
    id: store.newId(),
    ...parsed.value,
    created_at: now,
    updated_at: now,
  };
  store.rules.set(created.id, created);
  if (hasServiceRoleConfigured()) {
    const persisted = await dbUpsertRule(created);
    if (!persisted.ok) {
      return { ok: false, error: persisted.error, status: 500 };
    }
  }
  await writeAudit(actorId, 'whatsapp.rule.create', created.id, auditChangeMetadata(null, created));
  return { ok: true, value: created };
}

export async function adminSetAffiliateNotification(
  affiliateId: string,
  input: {
    admin_suspended?: boolean;
    admin_suspension_reason?: string | null;
    verification_status?: 'unverified' | 'pending' | 'verified';
    whatsapp_enabled?: boolean;
    whatsapp_number?: string | null;
    event_preferences?: Record<string, boolean>;
  },
  actorId: string,
): Promise<ServiceResult<AffiliateNotificationSettings>> {
  const hidden = await assertAffiliateVisible(affiliateId);
  if (hidden) return { ok: false, error: hidden, status: 404 };
  const store = getWhatsAppRuntimeStore();
  const now = store.nowIso();
  let current = store.preferences.get(affiliateId);
  if (!current && hasServiceRoleConfigured()) {
    current = (await dbGetAffiliatePreference(affiliateId)) ?? undefined;
  }
  current ??= {
    affiliate_id: affiliateId,
    whatsapp_enabled: false,
    whatsapp_number: null,
    verification_status: 'unverified' as const,
    admin_suspended: false,
    event_preferences: { 'lead.sold': true },
    updated_at: now,
  };

  const next: AffiliateNotificationSettings = {
    ...current,
    admin_suspended:
      input.admin_suspended === undefined
        ? current.admin_suspended
        : Boolean(input.admin_suspended),
    admin_suspension_reason:
      input.admin_suspension_reason === undefined
        ? current.admin_suspension_reason ?? null
        : input.admin_suspension_reason,
    verification_status:
      input.verification_status ?? current.verification_status,
    whatsapp_enabled:
      input.whatsapp_enabled === undefined
        ? current.whatsapp_enabled
        : Boolean(input.whatsapp_enabled),
    whatsapp_number:
      input.whatsapp_number === undefined
        ? current.whatsapp_number
        : input.whatsapp_number,
    event_preferences:
      input.event_preferences ?? current.event_preferences ?? { 'lead.sold': true },
    verified_at:
      input.verification_status === 'verified'
        ? now
        : input.verification_status
          ? null
          : current.verified_at ?? null,
    consent_updated_at: now,
    updated_at: now,
  };
  store.preferences.set(affiliateId, next);
  if (hasServiceRoleConfigured()) {
    const persisted = await dbUpsertAffiliatePreference(next);
    if (!persisted.ok) {
      return { ok: false, error: persisted.error, status: 500 };
    }
  }
  await writeAudit(actorId, 'whatsapp.affiliate_preference.update', affiliateId, auditChangeMetadata(
    {
      admin_suspended: current.admin_suspended,
      verification_status: current.verification_status,
      whatsapp_enabled: current.whatsapp_enabled,
      whatsapp_number: current.whatsapp_number,
      event_preferences: current.event_preferences,
    },
    {
      admin_suspended: next.admin_suspended,
      verification_status: next.verification_status,
      whatsapp_enabled: next.whatsapp_enabled,
      whatsapp_number: next.whatsapp_number,
      event_preferences: next.event_preferences,
    },
  ));
  return { ok: true, value: next };
}

export async function runWhatsAppWorker(
  actorId = 'system',
  limit = 10,
  clientOverride?: GreenApiClient,
): Promise<
  ServiceResult<{
    processed: number;
    accepted: number;
    skipped: number;
    failed: number;
  }>
> {
  const store = getWhatsAppRuntimeStore();
  const live = hasServiceRoleConfigured();
  if (live) {
    const settingsLive = await dbGetWhatsAppSettings();
    if (settingsLive) store.settings = settingsLive;
    for (const row of await dbListTemplates()) store.templates.set(row.id, row);
    for (const row of await dbListRules()) store.rules.set(row.id, row);
  }
  const settings = store.ensureSettings();
  const claimed = live
    ? await dbClaimQueueBatch(limit)
    : store.claimBatch(limit);
  let accepted = 0;
  let skipped = 0;
  let failed = 0;

  let client: GreenApiClient =
    clientOverride ??
    createGreenApiClient({
      apiUrl: settings.api_url,
      instanceId: settings.instance_id || 'missing',
      apiToken: 'missing',
      fetchImpl: async () =>
        new Response(JSON.stringify({ error: 'not_configured' }), {
          status: 503,
        }),
    });
  if (!clientOverride && settings.token_encrypted) {
    try {
      client = createGreenApiClient({
        apiUrl: settings.api_url,
        instanceId: settings.instance_id,
        apiToken: decryptSecret(settings.token_encrypted),
      });
    } catch {
      // leave stub client; sends will fail retryably
    }
  }

  for (const item of claimed) {
    let prefs = item.affiliate_id
      ? store.preferences.get(item.affiliate_id) ?? null
      : null;
    if (!prefs && item.affiliate_id && live) {
      prefs = await dbGetAffiliatePreference(item.affiliate_id);
      if (prefs) store.preferences.set(item.affiliate_id, prefs);
    }
    const result = await processNotificationQueueItem({
      item,
      settings: prefs,
      rules: [...store.rules.values()],
      templates: store.templates,
      provider_enabled: settings.is_enabled,
      client,
    });

    const patch =
      result.action === 'accepted'
        ? {
            status: 'sent' as const,
            delivery_status: 'accepted' as const,
            provider_message_id: result.provider_message_id,
            phone_redacted: result.phone_redacted,
            rendered_body_redacted: result.rendered_body_redacted,
            template_id: result.log.template_id,
            rule_id:
              [...store.rules.values()].find(
                (r) => r.template_id === result.log.template_id,
              )?.id ?? null,
            last_error_redacted: null,
          }
        : result.action === 'skipped'
          ? {
              status: 'sent' as const,
              delivery_status: 'skipped' as const,
              last_error_redacted: result.reason,
            }
          : {
              status:
                result.delivery_status === 'dead_letter'
                  ? ('dead_letter' as const)
                  : ('failed' as const),
              delivery_status: result.delivery_status,
              next_attempt_at: result.next_attempt_at ?? item.next_attempt_at,
              last_error_redacted: result.error,
            };

    if (result.action === 'accepted') accepted += 1;
    else if (result.action === 'skipped') skipped += 1;
    else failed += 1;

    if (live) {
      await dbUpdateQueueItem(item.id, patch);
      await dbAppendNotificationLog(result.log);
    } else {
      store.updateQueueItem(item.id, patch);
      store.appendLog(result.log);
    }
  }

  await writeAudit(actorId, 'whatsapp.worker.run', 'batch', auditChangeMetadata(null, null, {
    processed: claimed.length,
    accepted,
    skipped,
    failed,
  }));

  return {
    ok: true,
    value: {
      processed: claimed.length,
      accepted,
      skipped,
      failed,
    },
  };
}

export async function listNotificationLogs(filters: {
  affiliate_id?: string;
  phone?: string;
  event_type?: string;
  template_id?: string;
  status?: string;
  from?: string;
  to?: string;
  limit?: number;
}) {
  const gate = affiliateListGate(await resolvePartnerScope(), filters.affiliate_id);
  if (gate.kind === 'empty') return { ok: true as const, value: [] };
  const affiliate_id = gate.kind === 'eq' ? gate.id : filters.affiliate_id;
  if (hasServiceRoleConfigured()) {
    const rows = await dbSearchNotificationLogs({ ...filters, affiliate_id });
    const visible = gate.kind === 'in' ? rows.filter((row) => gate.ids.includes(String(row.affiliate_id))) : rows;
    return { ok: true as const, value: visible };
  }
  const store = getWhatsAppRuntimeStore();
  const rows = retainAffiliateRows(
    gate.kind === 'in' ? { mode: 'assigned', managerId: '', affiliateIds: gate.ids } : { mode: 'all' },
    store.searchLogs({ ...filters, affiliate_id }),
    (row) => row.affiliate_id,
  );
  return { ok: true as const, value: rows };
}

export async function listQueue(limit = 50) {
  const scope = await resolvePartnerScope();
  if (hasServiceRoleConfigured()) {
    const rows = retainAffiliateRows(scope, await dbListQueue(limit), (row) => row.affiliate_id);
    return { ok: true as const, value: rows };
  }
  const store = getWhatsAppRuntimeStore();
  const rows = retainAffiliateRows(
    scope,
    [...store.queue.values()].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
    (row) => row.affiliate_id,
  ).slice(0, limit);
  return { ok: true as const, value: rows };
}

export async function handleGreenApiWebhook(
  headers: Headers,
  body: unknown,
): Promise<ServiceResult<{ action: string }>> {
  const store = getWhatsAppRuntimeStore();
  if (hasServiceRoleConfigured()) {
    const liveSettings = await dbGetWhatsAppSettings();
    if (liveSettings) store.settings = liveSettings;
  }
  const settings = store.ensureSettings();
  const provided = extractWebhookSecret(headers);
  if (
    !verifyGreenApiWebhookSecret(provided, settings.webhook_secret_hash)
  ) {
    return { ok: false, error: 'UNAUTHORIZED', status: 401 };
  }

  const data = (body ?? {}) as Record<string, unknown>;
  const provider_message_id = String(
    data.idMessage ?? data.provider_message_id ?? '',
  ).trim();
  const status_raw = String(data.status ?? data.typeWebhook ?? '').trim();
  if (!provider_message_id || !status_raw) {
    return { ok: false, error: 'provider_message_id and status required', status: 400 };
  }

  const callbackInput = {
    provider_message_id,
    status_raw,
    provider_event_id: data.id
      ? String(data.id)
      : data.eventId
        ? String(data.eventId)
        : null,
    raw: redactForIntegrationLog(data),
    occurred_at: data.timestamp
      ? new Date(Number(data.timestamp) * 1000).toISOString()
      : undefined,
  };

  if (hasServiceRoleConfigured()) {
    const result = await dbApplyProviderCallback(callbackInput);
    if (!result.ok) {
      return { ok: false, error: result.error, status: 404 };
    }
    return { ok: true, value: { action: result.action } };
  }

  const result = store.applyProviderCallback(callbackInput);

  if (!result.ok) {
    return { ok: false, error: result.error, status: 404 };
  }
  return { ok: true, value: { action: result.action } };
}
