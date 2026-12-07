/**
 * Service-role persistence for postback configs + dispatch logs (ADR-049).
 */
import type { PostbackConfig, PostbackLog } from '@affluxa/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/service';
import { decryptSecret, encryptSecret } from '@/lib/integration/secret-crypto';

export type StoredPostback = PostbackConfig & { secret_value?: string | null };

function client(): SupabaseClient {
  return createServiceClient();
}

function asUuidOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  )
    ? value
    : null;
}

function mapConfig(row: Record<string, unknown>): StoredPostback {
  let secret_value: string | null = null;
  const encrypted = row.secret_encrypted;
  if (typeof encrypted === 'string' && encrypted.length > 0) {
    try {
      secret_value = decryptSecret(encrypted);
    } catch {
      secret_value = null;
    }
  }
  return {
    id: String(row.id),
    affiliate_id: String(row.affiliate_id),
    campaign_id: row.campaign_id == null ? null : String(row.campaign_id),
    name: String(row.name ?? ''),
    status: row.status as PostbackConfig['status'],
    url_template: String(row.url_template ?? ''),
    fire_on: Array.isArray(row.fire_on)
      ? (row.fire_on as PostbackConfig['fire_on'])
      : [],
    fire_on_status: Array.isArray(row.fire_on_status)
      ? (row.fire_on_status as PostbackConfig['fire_on_status'])
      : [],
    http_method: (row.http_method as PostbackConfig['http_method']) ?? 'GET',
    secret_header_name:
      row.secret_header_name == null ? null : String(row.secret_header_name),
    has_secret: Boolean(encrypted),
    secret_value,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function mapLog(row: Record<string, unknown>): PostbackLog {
  return {
    id: String(row.id),
    postback_config_id: String(row.postback_config_id),
    affiliate_id: String(row.affiliate_id),
    event_id: String(row.event_id),
    event_type: row.event_type as PostbackLog['event_type'],
    lead_status: row.lead_status == null ? null : String(row.lead_status),
    external_lead_id:
      row.external_lead_id == null ? null : String(row.external_lead_id),
    attempt: Number(row.attempt ?? 1),
    idempotency_key: String(row.idempotency_key),
    request_url_redacted: String(row.request_url_redacted ?? ''),
    request_method:
      (row.request_method as PostbackLog['request_method']) ?? 'GET',
    response_status:
      row.response_status == null ? null : Number(row.response_status),
    response_body_redacted:
      row.response_body_redacted == null
        ? null
        : String(row.response_body_redacted),
    latency_ms: row.latency_ms == null ? null : Number(row.latency_ms),
    outcome: row.outcome as PostbackLog['outcome'],
    error_message: row.error_message == null ? null : String(row.error_message),
    created_at: String(row.created_at),
  };
}

export async function dbListPostbackConfigs(filter?: {
  affiliate_id?: string;
}): Promise<StoredPostback[] | null> {
  try {
    let query = client()
      .from('postback_configs')
      .select(
        'id, affiliate_id, campaign_id, name, status, url_template, fire_on, fire_on_status, http_method, secret_header_name, secret_encrypted, created_at, updated_at',
      )
      .is('deleted_at', null)
      .order('name', { ascending: true });
    if (filter?.affiliate_id) query = query.eq('affiliate_id', filter.affiliate_id);
    const { data, error } = await query;
    if (error || !data) return null;
    return (data as Record<string, unknown>[]).map(mapConfig);
  } catch {
    return null;
  }
}

export async function dbGetPostbackConfig(
  id: string,
): Promise<StoredPostback | null> {
  try {
    const { data, error } = await client()
      .from('postback_configs')
      .select(
        'id, affiliate_id, campaign_id, name, status, url_template, fire_on, fire_on_status, http_method, secret_header_name, secret_encrypted, created_at, updated_at',
      )
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();
    if (error || !data) return null;
    return mapConfig(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function dbUpsertPostbackConfig(
  config: StoredPostback,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const secret_encrypted =
      config.secret_value && config.secret_value.trim() !== ''
        ? encryptSecret(config.secret_value)
        : null;
    const { error } = await client().from('postback_configs').upsert({
      id: config.id,
      affiliate_id: config.affiliate_id,
      campaign_id: asUuidOrNull(config.campaign_id),
      name: config.name,
      status: config.status,
      url_template: config.url_template,
      fire_on: config.fire_on,
      fire_on_status: config.fire_on_status ?? [],
      http_method: config.http_method,
      secret_header_name: config.secret_header_name,
      secret_encrypted,
      created_at: config.created_at,
      updated_at: config.updated_at,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to persist postback.',
    };
  }
}

export async function dbListPostbackLogs(filter?: {
  affiliate_id?: string;
  postback_config_id?: string;
  external_lead_id?: string;
  outcome?: string;
  q?: string;
}): Promise<PostbackLog[] | null> {
  try {
    let query = client()
      .from('postback_logs')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(500);
    if (filter?.affiliate_id) query = query.eq('affiliate_id', filter.affiliate_id);
    if (filter?.postback_config_id) query = query.eq('postback_config_id', filter.postback_config_id);
    if (filter?.external_lead_id) query = query.eq('external_lead_id', filter.external_lead_id);
    if (filter?.outcome) query = query.eq('outcome', filter.outcome);
    const { data, error } = await query;
    if (error || !data) return null;
    let rows = (data as Record<string, unknown>[]).map(mapLog);
    if (filter?.q) {
      const q = filter.q.trim().toLowerCase();
      rows = rows.filter((row) =>
        [
          row.event_id,
          row.external_lead_id,
          row.request_url_redacted,
          row.idempotency_key,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q),
      );
    }
    return rows;
  } catch {
    return null;
  }
}

export async function dbFindPostbackLogByIdempotency(
  key: string,
): Promise<PostbackLog | null> {
  try {
    const { data, error } = await client()
      .from('postback_logs')
      .select('*')
      .eq('idempotency_key', key)
      .maybeSingle();
    if (error || !data) return null;
    return mapLog(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function dbHasSuccessfulPostback(
  configId: string,
  eventId: string,
): Promise<boolean> {
  try {
    const { data, error } = await client()
      .from('postback_logs')
      .select('id')
      .eq('postback_config_id', configId)
      .eq('event_id', eventId)
      .eq('outcome', 'success')
      .limit(1);
    if (error || !data) return false;
    return data.length > 0;
  } catch {
    return false;
  }
}

export async function dbInsertPostbackLog(
  log: PostbackLog,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { error } = await client().from('postback_logs').insert({
      id: log.id,
      postback_config_id: log.postback_config_id,
      affiliate_id: log.affiliate_id,
      event_id: log.event_id,
      event_type: log.event_type,
      lead_status: log.lead_status ?? null,
      external_lead_id: log.external_lead_id,
      attempt: log.attempt,
      idempotency_key: log.idempotency_key,
      request_url_redacted: log.request_url_redacted,
      request_method: log.request_method,
      response_status: log.response_status,
      response_body_redacted: log.response_body_redacted,
      latency_ms: log.latency_ms,
      outcome: log.outcome,
      error_message: log.error_message,
      created_at: log.created_at,
    });
    if (error) {
      // Unique idempotency race — treat as success by re-reading.
      if (error.code === '23505') {
        return { ok: true };
      }
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to persist postback log.',
    };
  }
}

const POSTBACK_OUTCOMES = ['success', 'failed', 'skipped', 'duplicate'] as const;

export type PostbackOutcomeCounts = Record<(typeof POSTBACK_OUTCOMES)[number], number>;

/** Outcome totals for a reporting window. Null when the table cannot be read. */
export async function dbCountPostbackOutcomes(filter: {
  start: string | null;
  end: string | null;
  affiliateIds?: string[];
}): Promise<PostbackOutcomeCounts | null> {
  try {
    if (filter.affiliateIds && filter.affiliateIds.length === 0) {
      return { success: 0, failed: 0, skipped: 0, duplicate: 0 };
    }
    const counts = await Promise.all(
      POSTBACK_OUTCOMES.map(async (outcome) => {
        let query = client()
          .from('postback_logs')
          .select('id', { count: 'exact', head: true })
          .is('deleted_at', null)
          .eq('outcome', outcome);
        if (filter.start) query = query.gte('created_at', filter.start);
        if (filter.end) query = query.lt('created_at', filter.end);
        if (filter.affiliateIds?.length) query = query.in('affiliate_id', filter.affiliateIds);
        const { count, error } = await query;
        if (error) throw new Error(error.message);
        return count ?? 0;
      }),
    );
    return { success: counts[0] ?? 0, failed: counts[1] ?? 0, skipped: counts[2] ?? 0, duplicate: counts[3] ?? 0 };
  } catch {
    return null;
  }
}
