import { randomUUID } from 'node:crypto';
import {
  applyDeliveryStatusTransition,
  mapGreenApiWebhookStatus,
  type AffiliateNotificationSettings,
  type DeliveryStatus,
  type NotificationLog,
  type NotificationQueueItem,
  type NotificationRule,
  type NotificationTemplate,
  type QueueStatus,
  type WhatsAppSettingsRecord,
} from '@affluxa/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/service';

function client(): SupabaseClient {
  return createServiceClient();
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function mapSettings(row: Record<string, unknown>): WhatsAppSettingsRecord {
  return {
    id: String(row.id),
    instance_id: String(row.instance_id ?? ''),
    api_url: String(row.api_url ?? 'https://api.green-api.com'),
    token_encrypted:
      row.token_encrypted == null ? null : String(row.token_encrypted),
    token_last4: row.token_last4 == null ? null : String(row.token_last4),
    webhook_secret_hash:
      row.webhook_secret_hash == null ? null : String(row.webhook_secret_hash),
    connection_status: (row.connection_status ??
      'unknown') as WhatsAppSettingsRecord['connection_status'],
    last_tested_at:
      row.last_tested_at == null ? null : String(row.last_tested_at),
    last_error_redacted:
      row.last_error_redacted == null ? null : String(row.last_error_redacted),
    is_enabled: Boolean(row.is_enabled),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function mapQueueItem(row: Record<string, unknown>): NotificationQueueItem {
  return {
    id: String(row.id),
    integration_id: String(row.integration_id),
    lead_id: row.lead_id == null ? null : String(row.lead_id),
    external_lead_id: String(row.external_lead_id),
    event_id: String(row.event_id),
    event_type: String(row.event_type),
    status: row.status as QueueStatus,
    delivery_status: row.delivery_status as DeliveryStatus,
    attempts: Number(row.attempts ?? 0),
    max_attempts: Number(row.max_attempts ?? 5),
    affiliate_id: row.affiliate_id == null ? null : String(row.affiliate_id),
    campaign_id: row.campaign_id == null ? null : String(row.campaign_id),
    template_id: row.template_id == null ? null : String(row.template_id),
    rule_id: row.rule_id == null ? null : String(row.rule_id),
    phone_redacted:
      row.phone_redacted == null ? null : String(row.phone_redacted),
    rendered_body_redacted:
      row.rendered_body_redacted == null
        ? null
        : String(row.rendered_body_redacted),
    provider_message_id:
      row.provider_message_id == null ? null : String(row.provider_message_id),
    next_attempt_at: String(row.next_attempt_at ?? row.created_at),
    locked_at: row.locked_at == null ? null : String(row.locked_at),
    last_error_redacted:
      row.last_error_redacted == null ? null : String(row.last_error_redacted),
    payload_redacted: asRecord(row.payload_redacted),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export async function dbGetWhatsAppSettings(): Promise<WhatsAppSettingsRecord | null> {
  try {
    const { data, error } = await client()
      .from('whatsapp_settings')
      .select('*')
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    return mapSettings(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function dbUpsertWhatsAppSettings(
  row: WhatsAppSettingsRecord,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { error } = await client().from('whatsapp_settings').upsert({
      id: row.id,
      instance_id: row.instance_id,
      api_url: row.api_url,
      token_encrypted: row.token_encrypted,
      token_last4: row.token_last4,
      webhook_secret_hash: row.webhook_secret_hash,
      connection_status: row.connection_status,
      last_tested_at: row.last_tested_at,
      last_error_redacted: row.last_error_redacted,
      is_enabled: row.is_enabled,
      created_at: row.created_at,
      updated_at: row.updated_at,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to persist settings.',
    };
  }
}

export async function dbClaimQueueBatch(
  limit = 10,
): Promise<NotificationQueueItem[]> {
  try {
    const { data, error } = await client().rpc('claim_notification_queue_batch', {
      p_limit: limit,
    });
    if (error || !data) return [];
    return (data as Record<string, unknown>[]).map(mapQueueItem);
  } catch {
    return [];
  }
}

export async function dbUpdateQueueItem(
  id: string,
  patch: Partial<NotificationQueueItem>,
): Promise<void> {
  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  for (const key of [
    'status',
    'delivery_status',
    'attempts',
    'provider_message_id',
    'phone_redacted',
    'rendered_body_redacted',
    'template_id',
    'rule_id',
    'last_error_redacted',
    'next_attempt_at',
    'locked_at',
  ] as const) {
    if (patch[key] !== undefined) payload[key] = patch[key];
  }
  await client().from('notification_queue').update(payload).eq('id', id);
}

export async function dbAppendNotificationLog(
  log: Omit<NotificationLog, 'id' | 'created_at'> & {
    id?: string;
    created_at?: string;
  },
): Promise<void> {
  await client().from('notification_logs').insert({
    id: log.id ?? randomUUID(),
    queue_id: log.queue_id,
    affiliate_id: log.affiliate_id,
    event_type: log.event_type,
    event_id: log.event_id,
    template_id: log.template_id,
    phone_redacted: log.phone_redacted,
    attempt: log.attempt,
    request_redacted: log.request_redacted ?? {},
    response_redacted: log.response_redacted ?? {},
    outcome: log.outcome,
    error_message: log.error_message,
    created_at: log.created_at ?? new Date().toISOString(),
  });
}

export async function dbListQueue(limit = 50): Promise<NotificationQueueItem[]> {
  try {
    const { data, error } = await client()
      .from('notification_queue')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return (data as Record<string, unknown>[]).map(mapQueueItem);
  } catch {
    return [];
  }
}

export async function dbListTemplates(): Promise<NotificationTemplate[]> {
  try {
    const { data, error } = await client()
      .from('notification_templates')
      .select('*')
      .is('deleted_at', null)
      .order('name', { ascending: true });
    if (error || !data) return [];
    return data.map((row) => ({
      id: String(row.id),
      name: String(row.name ?? ''),
      event_type: String(row.event_type ?? 'lead.sold'),
      body: String(row.body ?? ''),
      version: Number(row.version ?? 1),
      status: (row.status ?? 'draft') as NotificationTemplate['status'],
      created_by: row.created_by == null ? null : String(row.created_by),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    }));
  } catch {
    return [];
  }
}

export async function dbUpsertTemplate(
  template: NotificationTemplate,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const supabase = client();
    const createdBy =
      template.created_by &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        template.created_by,
      )
        ? template.created_by
        : null;
    const { error } = await supabase.from('notification_templates').upsert({
      id: template.id,
      name: template.name,
      event_type: template.event_type,
      body: template.body,
      version: template.version,
      status: template.status,
      created_by: createdBy,
      created_at: template.created_at,
      updated_at: template.updated_at,
    });
    if (error) return { ok: false, error: error.message };
    await supabase.from('notification_template_versions').upsert(
      {
        template_id: template.id,
        version: template.version,
        body: template.body,
        status: template.status,
        changed_by: createdBy,
        created_at: template.updated_at,
      },
      { onConflict: 'template_id,version' },
    );
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to persist template.',
    };
  }
}

export async function dbListRules(): Promise<NotificationRule[]> {
  try {
    const { data, error } = await client()
      .from('notification_rules')
      .select('*')
      .is('deleted_at', null)
      .order('name', { ascending: true });
    if (error || !data) return [];
    return data.map((row) => ({
      id: String(row.id),
      name: String(row.name ?? ''),
      event_type: String(row.event_type ?? 'lead.sold'),
      enabled: Boolean(row.enabled),
      template_id: String(row.template_id),
      campaign_ids: Array.isArray(row.campaign_ids)
        ? row.campaign_ids.map((id: unknown) => String(id))
        : [],
      require_verified: Boolean(row.require_verified),
      require_opt_in: Boolean(row.require_opt_in),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    }));
  } catch {
    return [];
  }
}

export async function dbUpsertRule(
  rule: NotificationRule,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { error } = await client().from('notification_rules').upsert({
      id: rule.id,
      name: rule.name,
      event_type: rule.event_type,
      enabled: rule.enabled,
      template_id: rule.template_id,
      campaign_ids: rule.campaign_ids,
      require_verified: rule.require_verified,
      require_opt_in: rule.require_opt_in,
      created_at: rule.created_at,
      updated_at: rule.updated_at,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to persist rule.',
    };
  }
}

export async function dbGetAffiliatePreference(
  affiliateId: string,
): Promise<AffiliateNotificationSettings | null> {
  try {
    const { data, error } = await client()
      .from('affiliate_notification_settings')
      .select('*')
      .eq('affiliate_id', affiliateId)
      .maybeSingle();
    if (error || !data) return null;
    return {
      affiliate_id: String(data.affiliate_id),
      whatsapp_enabled: Boolean(data.whatsapp_enabled),
      whatsapp_number:
        data.whatsapp_number == null ? null : String(data.whatsapp_number),
      verification_status:
        (data.verification_status as AffiliateNotificationSettings['verification_status']) ??
        'unverified',
      verified_at: data.verified_at == null ? null : String(data.verified_at),
      admin_suspended: Boolean(data.admin_suspended),
      admin_suspension_reason:
        data.admin_suspension_reason == null
          ? null
          : String(data.admin_suspension_reason),
      event_preferences: asRecord(
        data.event_preferences,
      ) as AffiliateNotificationSettings['event_preferences'],
      consent_updated_at:
        data.consent_updated_at == null
          ? null
          : String(data.consent_updated_at),
      updated_at: String(data.updated_at),
    };
  } catch {
    return null;
  }
}

export async function dbUpsertAffiliatePreference(
  prefs: AffiliateNotificationSettings,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { error } = await client()
      .from('affiliate_notification_settings')
      .upsert({
        affiliate_id: prefs.affiliate_id,
        whatsapp_enabled: prefs.whatsapp_enabled,
        whatsapp_number: prefs.whatsapp_number,
        verification_status: prefs.verification_status,
        verified_at: prefs.verified_at ?? null,
        admin_suspended: prefs.admin_suspended,
        admin_suspension_reason: prefs.admin_suspension_reason ?? null,
        event_preferences: prefs.event_preferences ?? {},
        consent_updated_at: prefs.consent_updated_at ?? null,
        updated_at: prefs.updated_at,
      });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : 'Failed to persist preferences.',
    };
  }
}

export async function dbApplyProviderCallback(input: {
  provider_message_id: string;
  status_raw: string;
  provider_event_id?: string | null;
  raw?: unknown;
  occurred_at?: string;
}): Promise<
  | { ok: true; action: string }
  | { ok: false; error: string }
> {
  try {
    const supabase = client();
    const mapped = mapGreenApiWebhookStatus(input.status_raw);
    if (!mapped) {
      return { ok: false, error: 'Unrecognized provider status.' };
    }
    const { data: item, error } = await supabase
      .from('notification_queue')
      .select('*')
      .eq('provider_message_id', input.provider_message_id)
      .maybeSingle();
    if (error || !item) {
      return { ok: false, error: 'Queue item not found for provider message.' };
    }
    const current = mapQueueItem(item as Record<string, unknown>);
    const nextStatus = applyDeliveryStatusTransition(
      current.delivery_status,
      mapped,
    );
    const now = input.occurred_at ?? new Date().toISOString();
    const changed = nextStatus !== current.delivery_status;
    if (changed) {
      await supabase
        .from('notification_queue')
        .update({
          delivery_status: nextStatus,
          updated_at: now,
        })
        .eq('id', current.id);
    }
    const { error: histErr } = await supabase
      .from('notification_status_history')
      .insert({
        id: randomUUID(),
        queue_id: current.id,
        provider_message_id: input.provider_message_id,
        from_status: current.delivery_status,
        to_status: nextStatus,
        provider_event_id: input.provider_event_id ?? null,
        raw_redacted: input.raw ?? {},
        occurred_at: now,
        created_at: now,
      });
    if (histErr && /unique|duplicate/i.test(histErr.message)) {
      return { ok: true, action: 'duplicate' };
    }
    if (histErr) return { ok: false, error: histErr.message };
    return {
      ok: true,
      action: changed ? 'updated' : 'noop',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Webhook apply failed.',
    };
  }
}

export async function dbSearchNotificationLogs(filters: {
  affiliate_id?: string;
  event_type?: string;
  template_id?: string;
  status?: string;
  from?: string;
  to?: string;
  limit?: number;
}): Promise<NotificationLog[]> {
  try {
    let query = client()
      .from('notification_logs')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(Math.min(Math.max(filters.limit ?? 50, 1), 200));
    if (filters.affiliate_id) query = query.eq('affiliate_id', filters.affiliate_id);
    if (filters.event_type) query = query.eq('event_type', filters.event_type);
    if (filters.template_id) query = query.eq('template_id', filters.template_id);
    if (filters.status) query = query.eq('outcome', filters.status);
    if (filters.from) query = query.gte('created_at', filters.from);
    if (filters.to) query = query.lte('created_at', filters.to);
    const { data, error } = await query;
    if (error || !data) return [];
    return data.map((row) => ({
      id: String(row.id),
      queue_id: row.queue_id == null ? null : String(row.queue_id),
      affiliate_id: row.affiliate_id == null ? null : String(row.affiliate_id),
      event_type: String(row.event_type),
      event_id: row.event_id == null ? null : String(row.event_id),
      template_id: row.template_id == null ? null : String(row.template_id),
      phone_redacted:
        row.phone_redacted == null ? null : String(row.phone_redacted),
      attempt: Number(row.attempt ?? 0),
      request_redacted: row.request_redacted ?? {},
      response_redacted: row.response_redacted ?? {},
      outcome: row.outcome as NotificationLog['outcome'],
      error_message:
        row.error_message == null ? null : String(row.error_message),
      created_at: String(row.created_at),
    }));
  } catch {
    return [];
  }
}

const REPORT_LIMIT = 8_000;

function boundCreatedAt<T>(query: T, start: string | null, end: string | null): T {
  let next = query as {
    gte: (column: string, value: string) => typeof next;
    lt: (column: string, value: string) => typeof next;
  };
  if (start) next = next.gte('created_at', start);
  if (end) next = next.lt('created_at', end);
  return next as T;
}

/** Queue and log rows for dashboard counts. Bodies and phone text stay in the database. */
export async function dbWhatsAppReportSources(input: {
  start: string | null;
  end: string | null;
  affiliateIds?: string[];
}): Promise<{ queue: NotificationQueueItem[]; logs: NotificationLog[] } | null> {
  try {
    if (input.affiliateIds && input.affiliateIds.length === 0) return { queue: [], logs: [] };
    const supabase = client();
    let queueQuery = supabase
      .from('notification_queue')
      .select(
        'id, integration_id, lead_id, external_lead_id, event_id, event_type, status, delivery_status, attempts, max_attempts, affiliate_id, campaign_id, template_id, rule_id, created_at, updated_at',
      )
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(REPORT_LIMIT);
    let logQuery = supabase
      .from('notification_logs')
      .select('id, queue_id, affiliate_id, event_type, event_id, template_id, attempt, outcome, created_at')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(REPORT_LIMIT);
    if (input.affiliateIds?.length) {
      queueQuery = queueQuery.in('affiliate_id', input.affiliateIds);
      logQuery = logQuery.in('affiliate_id', input.affiliateIds);
    }
    const [queueResult, logResult] = await Promise.all([
      boundCreatedAt(queueQuery, input.start, input.end),
      boundCreatedAt(logQuery, input.start, input.end),
    ]);
    if (queueResult.error || logResult.error) return null;
    return {
      queue: ((queueResult.data ?? []) as Record<string, unknown>[]).map(mapQueueItem),
      logs: ((logResult.data ?? []) as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        queue_id: row.queue_id == null ? null : String(row.queue_id),
        affiliate_id: row.affiliate_id == null ? null : String(row.affiliate_id),
        event_type: String(row.event_type ?? ''),
        event_id: row.event_id == null ? null : String(row.event_id),
        template_id: row.template_id == null ? null : String(row.template_id),
        phone_redacted: null,
        attempt: Number(row.attempt ?? 0),
        request_redacted: {},
        response_redacted: {},
        outcome: row.outcome as NotificationLog['outcome'],
        error_message: null,
        created_at: String(row.created_at),
      })),
    };
  } catch {
    return null;
  }
}
