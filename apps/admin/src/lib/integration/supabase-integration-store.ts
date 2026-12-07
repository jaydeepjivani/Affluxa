import { randomUUID } from 'node:crypto';
import {
  DEFAULT_IDENTITY_MAPPING,
  INTEGRATION_REPLAY_TTL_SECONDS,
  type IntegrationIngestStore,
  type IntegrationKeyMaterial,
  type IntegrationRecord,
  type LeadProjection,
  type LeadStatus,
  type LeadTracking,
  type MappingConfig,
  type RequestLogRecord,
  type StoredEvent,
} from '@affluxa/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/service';
import { decryptSecret } from './secret-crypto';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item));
}

function mapIntegration(row: Record<string, unknown>): IntegrationRecord {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    slug: String(row.slug ?? ''),
    status: row.status as IntegrationRecord['status'],
    description: String(row.description ?? ''),
    ip_allowlist: asStringArray(row.ip_allowlist),
    rate_limit_per_minute: Number(row.rate_limit_per_minute ?? 120),
    permissions: asStringArray(row.permissions),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export function mapLeadRow(row: Record<string, unknown>): LeadProjection {
  const tracking = asRecord(row.tracking);
  return {
    id: String(row.id),
    integration_id: String(row.integration_id),
    external_lead_id: String(row.external_lead_id),
    campaign_external_id:
      row.campaign_external_id == null ? null : String(row.campaign_external_id),
    affiliate_external_id:
      row.affiliate_external_id == null ? null : String(row.affiliate_external_id),
    campaign_id: row.campaign_id == null ? null : String(row.campaign_id),
    affiliate_id: row.affiliate_id == null ? null : String(row.affiliate_id),
    status: row.status as LeadStatus,
    region: row.region == null ? null : String(row.region),
    country: row.country == null ? null : String(row.country),
    payout: row.payout == null || row.payout === '' ? null : Number(row.payout),
    currency: row.currency == null ? null : String(row.currency),
    filter_reason: row.filter_reason == null ? null : String(row.filter_reason),
    tracking: tracking as LeadTracking,
    fields: asRecord(row.fields),
    metadata: asRecord(row.metadata),
    source_occurred_at:
      row.source_occurred_at == null ? null : String(row.source_occurred_at),
    accepted_at: row.accepted_at == null ? null : String(row.accepted_at),
    sold_at: row.sold_at == null ? null : String(row.sold_at),
    last_event_id: row.last_event_id == null ? null : String(row.last_event_id),
    last_event_occurred_at:
      row.last_event_occurred_at == null
        ? null
        : String(row.last_event_occurred_at),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function mapStoredEvent(row: Record<string, unknown>): StoredEvent {
  return {
    integration_id: String(row.integration_id),
    event_id: String(row.event_id),
    event_type: row.event_type as StoredEvent['event_type'],
    external_lead_id: String(row.external_lead_id),
    occurred_at: String(row.occurred_at),
    received_at: String(row.received_at),
    payload_redacted: row.payload_redacted ?? {},
    side_effects: asRecord(row.side_effects) as StoredEvent['side_effects'],
  };
}

function mapRequestLog(row: Record<string, unknown>): RequestLogRecord {
  return {
    id: String(row.id),
    integration_id: String(row.integration_id),
    request_id: String(row.request_id),
    method: String(row.method),
    path: String(row.path),
    status_code: Number(row.status_code),
    outcome: row.outcome as RequestLogRecord['outcome'],
    error_code: row.error_code == null ? null : String(row.error_code),
    duration_ms: Number(row.duration_ms ?? 0),
    received_at: String(row.received_at),
    metadata_redacted: row.metadata_redacted ?? {},
  };
}

function isUniqueViolation(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === '23505') return true;
  return /duplicate key|unique constraint/i.test(error.message ?? '');
}

/** Service-role IntegrationIngestStore backed by live Supabase (ADR-043). */
export class SupabaseIntegrationStore implements IntegrationIngestStore {
  private readonly client: SupabaseClient;

  constructor(client?: SupabaseClient) {
    this.client = client ?? createServiceClient();
  }

  async getKeyByKeyId(keyId: string): Promise<IntegrationKeyMaterial | null> {
    const { data, error } = await this.client
      .from('integration_api_keys')
      .select('key_id, integration_id, secret_encrypted, status')
      .eq('key_id', keyId)
      .maybeSingle();
    if (error || !data) return null;
    try {
      const secret = decryptSecret(String(data.secret_encrypted));
      return {
        key_id: String(data.key_id),
        integration_id: String(data.integration_id),
        secret,
        status: data.status as IntegrationKeyMaterial['status'],
      };
    } catch {
      return null;
    }
  }

  async getKeyBySecretHash(secretHash: string): Promise<IntegrationKeyMaterial | null> {
    const { data, error } = await this.client
      .from('integration_api_keys')
      .select('key_id, integration_id, secret_encrypted, secret_hash, status')
      .eq('secret_hash', secretHash)
      .maybeSingle();
    if (error || !data) return null;
    try {
      const secret = decryptSecret(String(data.secret_encrypted));
      return {
        key_id: String(data.key_id),
        integration_id: String(data.integration_id),
        secret,
        status: data.status as IntegrationKeyMaterial['status'],
      };
    } catch {
      return null;
    }
  }

  async getIntegration(integrationId: string): Promise<IntegrationRecord | null> {
    const { data, error } = await this.client
      .from('integrations')
      .select('*')
      .eq('id', integrationId)
      .maybeSingle();
    if (error || !data) return null;
    return mapIntegration(data as Record<string, unknown>);
  }

  async getMappingConfig(integrationId: string): Promise<MappingConfig> {
    const [fields, statuses] = await Promise.all([
      this.client
        .from('integration_field_mappings')
        .select(
          'id, source_path, target_path, value_type, required, default_value',
        )
        .eq('integration_id', integrationId),
      this.client
        .from('integration_status_mappings')
        .select('source_status, target_status')
        .eq('integration_id', integrationId),
    ]);

    const field_mappings = (fields.data ?? []).map((row) => ({
      id: String(row.id),
      source_path: String(row.source_path),
      target_path: String(row.target_path),
      value_type: row.value_type as MappingConfig['field_mappings'][number]['value_type'],
      required: Boolean(row.required),
      default_value: row.default_value == null ? null : String(row.default_value),
    }));
    const status_mappings = (statuses.data ?? []).map((row) => ({
      source_status: String(row.source_status),
      target_status: row.target_status as LeadStatus,
    }));

    if (field_mappings.length === 0 && status_mappings.length === 0) {
      return DEFAULT_IDENTITY_MAPPING;
    }
    return { field_mappings, status_mappings };
  }

  async hasReplay(integrationId: string, requestId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('integration_replay_guard')
      .select('expires_at')
      .eq('integration_id', integrationId)
      .eq('request_id', requestId)
      .maybeSingle();
    if (error || !data) return false;
    return Date.parse(String(data.expires_at)) > Date.now();
  }

  async recordReplay(
    integrationId: string,
    requestId: string,
    ttlSeconds = INTEGRATION_REPLAY_TTL_SECONDS,
  ): Promise<void> {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
    await this.client.from('integration_replay_guard').upsert(
      {
        integration_id: integrationId,
        request_id: requestId,
        expires_at: expiresAt,
      },
      { onConflict: 'integration_id,request_id' },
    );
  }

  async findEvent(
    integrationId: string,
    eventId: string,
  ): Promise<StoredEvent | null> {
    const { data, error } = await this.client
      .from('integration_events')
      .select('*')
      .eq('integration_id', integrationId)
      .eq('event_id', eventId)
      .maybeSingle();
    if (error || !data) return null;
    return mapStoredEvent(data as Record<string, unknown>);
  }

  async saveEvent(event: StoredEvent): Promise<'created' | 'duplicate'> {
    const { error } = await this.client.from('integration_events').insert({
      integration_id: event.integration_id,
      event_id: event.event_id,
      event_type: event.event_type,
      external_lead_id: event.external_lead_id,
      occurred_at: event.occurred_at,
      received_at: event.received_at,
      payload_redacted: event.payload_redacted ?? {},
      side_effects: event.side_effects ?? {},
    });
    if (isUniqueViolation(error)) return 'duplicate';
    if (error) throw new Error(error.message);
    return 'created';
  }

  async findLead(
    integrationId: string,
    externalLeadId: string,
  ): Promise<LeadProjection | null> {
    const { data, error } = await this.client
      .from('leads')
      .select('*')
      .eq('integration_id', integrationId)
      .eq('external_lead_id', externalLeadId)
      .maybeSingle();
    if (error || !data) return null;
    return mapLeadRow(data as Record<string, unknown>);
  }

  async resolveClickAttribution(
    clickId: string,
  ): Promise<{ campaign_id: string | null; affiliate_id: string | null } | null> {
    const id = clickId.trim();
    if (!id) return null;
    const { data, error } = await this.client
      .from('rotator_clicks')
      .select('campaign_id, affiliate_id')
      .eq('click_id', id)
      .maybeSingle();
    if (error || !data) return null;
    return {
      campaign_id: data.campaign_id == null ? null : String(data.campaign_id),
      affiliate_id: data.affiliate_id == null ? null : String(data.affiliate_id),
    };
  }

  async upsertLead(lead: LeadProjection): Promise<LeadProjection> {
    const row = {
      id: lead.id,
      integration_id: lead.integration_id,
      external_lead_id: lead.external_lead_id,
      campaign_external_id: lead.campaign_external_id,
      affiliate_external_id: lead.affiliate_external_id,
      campaign_id: lead.campaign_id,
      affiliate_id: lead.affiliate_id,
      status: lead.status,
      region: lead.region,
      country: lead.country,
      payout: lead.payout,
      currency: lead.currency,
      filter_reason: lead.filter_reason,
      tracking: lead.tracking ?? {},
      fields: lead.fields ?? {},
      metadata: lead.metadata ?? {},
      source_occurred_at: lead.source_occurred_at,
      accepted_at: lead.accepted_at,
      sold_at: lead.sold_at,
      last_event_id: lead.last_event_id,
      last_event_occurred_at: lead.last_event_occurred_at,
      created_at: lead.created_at,
      updated_at: lead.updated_at,
    };
    const { data, error } = await this.client
      .from('leads')
      .upsert(row, { onConflict: 'integration_id,external_lead_id' })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapLeadRow(data as Record<string, unknown>);
  }

  async appendStatusHistory(entry: {
    lead_id: string;
    integration_id: string;
    event_id: string;
    from_status: LeadStatus | null;
    to_status: LeadStatus;
    occurred_at: string;
  }): Promise<void> {
    const { error } = await this.client.from('lead_status_history').insert({
      lead_id: entry.lead_id,
      integration_id: entry.integration_id,
      event_id: entry.event_id,
      from_status: entry.from_status,
      to_status: entry.to_status,
      occurred_at: entry.occurred_at,
    });
    if (error && !isUniqueViolation(error)) throw new Error(error.message);
  }

  async appendPayoutHistory(entry: {
    lead_id: string;
    integration_id: string;
    event_id: string;
    payout: number;
    currency: string | null;
    occurred_at: string;
  }): Promise<void> {
    const { error } = await this.client.from('lead_payout_history').insert({
      lead_id: entry.lead_id,
      integration_id: entry.integration_id,
      event_id: entry.event_id,
      payout: entry.payout,
      currency: entry.currency,
      occurred_at: entry.occurred_at,
    });
    if (error && !isUniqueViolation(error)) throw new Error(error.message);
  }

  async appendFilterLog(entry: {
    lead_id: string;
    integration_id: string;
    event_id: string;
    filter_reason: string;
    occurred_at: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    const { error } = await this.client.from('lead_filter_logs').insert({
      lead_id: entry.lead_id,
      integration_id: entry.integration_id,
      event_id: entry.event_id,
      filter_reason: entry.filter_reason,
      occurred_at: entry.occurred_at,
      metadata: entry.metadata ?? {},
    });
    if (error && !isUniqueViolation(error)) throw new Error(error.message);
  }

  async applyAcceptedCap(input: {
    integration_id: string;
    event_id: string;
    external_lead_id: string;
    tracking: LeadTracking;
  }): Promise<'counted' | 'duplicate' | 'skipped'> {
    const { data, error } = await this.client.rpc(
      'reserve_rotator_accepted_conversion',
      {
        p_integration_id: input.integration_id,
        p_external_lead_id: input.external_lead_id,
        p_event_id: input.event_id,
        p_rotator_id: input.tracking.rotator_id ?? null,
        p_destination_id: input.tracking.destination_id ?? null,
        p_click_id: input.tracking.click_id ?? null,
        p_occurred_at: null,
      },
    );
    if (error) return 'skipped';
    const result = String(data ?? 'skipped');
    if (result === 'counted' || result === 'duplicate' || result === 'skipped') {
      return result;
    }
    return 'skipped';
  }

  async enqueueSoldWhatsApp(input: {
    integration_id: string;
    event_id: string;
    external_lead_id: string;
    lead_id: string;
    affiliate_id?: string | null;
    campaign_id?: string | null;
  }): Promise<'queued' | 'duplicate' | 'skipped'> {
    const { data, error } = await this.client.rpc(
      'enqueue_sold_whatsapp_notification',
      {
        p_integration_id: input.integration_id,
        p_lead_id: input.lead_id,
        p_external_lead_id: input.external_lead_id,
        p_event_id: input.event_id,
        p_affiliate_id: input.affiliate_id ?? null,
        p_campaign_id: input.campaign_id ?? null,
      },
    );
    if (error) return 'skipped';
    const result = String(data ?? 'skipped');
    if (result === 'queued' || result === 'duplicate' || result === 'skipped') {
      return result;
    }
    return 'skipped';
  }

  async recordRequestLog(log: RequestLogRecord): Promise<void> {
    const { error } = await this.client.from('integration_request_logs').insert({
      id: log.id,
      integration_id: log.integration_id,
      request_id: log.request_id,
      method: log.method,
      path: log.path,
      status_code: log.status_code,
      outcome: log.outcome,
      error_code: log.error_code,
      duration_ms: log.duration_ms,
      received_at: log.received_at,
      metadata_redacted: log.metadata_redacted ?? {},
    });
    if (error && !isUniqueViolation(error)) {
      // Best-effort observability; do not fail ingest.
    }
  }

  async getRequestLog(
    integrationId: string,
    requestId: string,
  ): Promise<RequestLogRecord | null> {
    const { data, error } = await this.client
      .from('integration_request_logs')
      .select('*')
      .eq('integration_id', integrationId)
      .eq('request_id', requestId)
      .order('received_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    return mapRequestLog(data as Record<string, unknown>);
  }

  newId(): string {
    return randomUUID();
  }

  nowIso(): string {
    return new Date().toISOString();
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __affluxaSupabaseIntegrationStore: SupabaseIntegrationStore | undefined;
}

export function getSupabaseIntegrationStore(): SupabaseIntegrationStore {
  if (!globalThis.__affluxaSupabaseIntegrationStore) {
    globalThis.__affluxaSupabaseIntegrationStore = new SupabaseIntegrationStore();
  }
  return globalThis.__affluxaSupabaseIntegrationStore;
}

export function resetSupabaseIntegrationStoreForTests(): void {
  globalThis.__affluxaSupabaseIntegrationStore = undefined;
}
