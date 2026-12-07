import { randomUUID } from 'node:crypto';
import { hashIntegrationSecret } from './integration-auth';
import type { MappingConfig } from './integration-mapping';
import { DEFAULT_IDENTITY_MAPPING } from './integration-mapping';
import type {
  IntegrationIngestStore,
  IntegrationKeyMaterial,
  RequestLogRecord,
  StoredEvent,
} from './integration-ingest';
import type { IntegrationRecord } from './integrations';
import type { LeadProjection, LeadStatus, LeadTracking } from './lead-projection';
import { getWhatsAppMemoryStore } from './whatsapp-store';

type StatusHistory = {
  lead_id: string;
  integration_id: string;
  event_id: string;
  from_status: LeadStatus | null;
  to_status: LeadStatus;
  occurred_at: string;
};

type PayoutHistory = {
  lead_id: string;
  integration_id: string;
  event_id: string;
  payout: number;
  currency: string | null;
  occurred_at: string;
};

type FilterLog = {
  lead_id: string;
  integration_id: string;
  event_id: string;
  filter_reason: string;
  occurred_at: string;
  metadata?: Record<string, unknown>;
};

type CapKey = string;
type WhatsAppKey = string;

/** Deterministic in-memory store for unit/integration tests (M09). */
export class MemoryIntegrationStore implements IntegrationIngestStore {
  integrations = new Map<string, IntegrationRecord>();
  keys = new Map<string, IntegrationKeyMaterial>();
  mappings = new Map<string, MappingConfig>();
  replays = new Set<string>();
  events = new Map<string, StoredEvent>();
  leads = new Map<string, LeadProjection>();
  /** click_id → Affluxa campaign and affiliate, used by ingest tests. */
  clickAttributions = new Map<string, { campaign_id: string | null; affiliate_id: string | null }>();
  statusHistory: StatusHistory[] = [];
  payoutHistory: PayoutHistory[] = [];
  filterLogs: FilterLog[] = [];
  requestLogs: RequestLogRecord[] = [];
  acceptedCaps = new Map<CapKey, true>();
  whatsappQueue = new Map<WhatsAppKey, true>();
  clockIso: string | null = null;

  seedIntegration(integration: IntegrationRecord, key: IntegrationKeyMaterial): void {
    this.integrations.set(integration.id, integration);
    this.keys.set(key.key_id, key);
  }

  setMapping(integrationId: string, config: MappingConfig): void {
    this.mappings.set(integrationId, config);
  }

  async getKeyByKeyId(keyId: string): Promise<IntegrationKeyMaterial | null> {
    return this.keys.get(keyId) ?? null;
  }

  async getKeyBySecretHash(secretHash: string): Promise<IntegrationKeyMaterial | null> {
    for (const key of this.keys.values()) {
      if (hashIntegrationSecret(key.secret) === secretHash) return key;
    }
    return null;
  }

  async getIntegration(integrationId: string): Promise<IntegrationRecord | null> {
    return this.integrations.get(integrationId) ?? null;
  }

  async getMappingConfig(integrationId: string): Promise<MappingConfig> {
    return this.mappings.get(integrationId) ?? DEFAULT_IDENTITY_MAPPING;
  }

  async hasReplay(integrationId: string, requestId: string): Promise<boolean> {
    return this.replays.has(`${integrationId}:${requestId}`);
  }

  async recordReplay(integrationId: string, requestId: string): Promise<void> {
    this.replays.add(`${integrationId}:${requestId}`);
  }

  async findEvent(integrationId: string, eventId: string): Promise<StoredEvent | null> {
    return this.events.get(`${integrationId}:${eventId}`) ?? null;
  }

  async saveEvent(event: StoredEvent): Promise<'created' | 'duplicate'> {
    const key = `${event.integration_id}:${event.event_id}`;
    if (this.events.has(key)) return 'duplicate';
    this.events.set(key, event);
    return 'created';
  }

  async findLead(
    integrationId: string,
    externalLeadId: string,
  ): Promise<LeadProjection | null> {
    return this.leads.get(`${integrationId}:${externalLeadId}`) ?? null;
  }

  async resolveClickAttribution(
    clickId: string,
  ): Promise<{ campaign_id: string | null; affiliate_id: string | null } | null> {
    return this.clickAttributions.get(clickId) ?? null;
  }

  async upsertLead(lead: LeadProjection): Promise<LeadProjection> {
    this.leads.set(`${lead.integration_id}:${lead.external_lead_id}`, lead);
    return lead;
  }

  async appendStatusHistory(entry: StatusHistory): Promise<void> {
    this.statusHistory.push(entry);
  }

  async appendPayoutHistory(entry: PayoutHistory): Promise<void> {
    this.payoutHistory.push(entry);
  }

  async appendFilterLog(entry: FilterLog): Promise<void> {
    const dup = this.filterLogs.some(
      (row) =>
        row.integration_id === entry.integration_id &&
        row.event_id === entry.event_id,
    );
    if (!dup) this.filterLogs.push(entry);
  }

  async applyAcceptedCap(input: {
    integration_id: string;
    event_id: string;
    external_lead_id: string;
    tracking: LeadTracking;
  }): Promise<'counted' | 'duplicate' | 'skipped'> {
    if (!input.tracking.rotator_id || !input.tracking.destination_id) {
      return 'skipped';
    }
    const dedupe = `${input.integration_id}:${input.external_lead_id}:accepted`;
    if (this.acceptedCaps.has(dedupe)) return 'duplicate';
    this.acceptedCaps.set(dedupe, true);
    return 'counted';
  }

  async enqueueSoldWhatsApp(input: {
    integration_id: string;
    event_id: string;
    external_lead_id: string;
    lead_id: string;
    affiliate_id?: string | null;
    campaign_id?: string | null;
  }): Promise<'queued' | 'duplicate' | 'skipped'> {
    const dedupe = `${input.integration_id}:${input.external_lead_id}:sold`;
    if (this.whatsappQueue.has(dedupe)) return 'duplicate';
    this.whatsappQueue.set(dedupe, true);
    // Mirror into M06 WhatsApp runtime queue (non-blocking, idempotent).
    getWhatsAppMemoryStore().enqueueSold({
      integration_id: input.integration_id,
      lead_id: input.lead_id,
      external_lead_id: input.external_lead_id,
      event_id: input.event_id,
      affiliate_id: input.affiliate_id ?? null,
      campaign_id: input.campaign_id ?? null,
    });
    return 'queued';
  }

  async recordRequestLog(log: RequestLogRecord): Promise<void> {
    this.requestLogs.push(log);
  }

  async getRequestLog(
    integrationId: string,
    requestId: string,
  ): Promise<RequestLogRecord | null> {
    return (
      this.requestLogs.find(
        (l) => l.integration_id === integrationId && l.request_id === requestId,
      ) ?? null
    );
  }

  newId(): string {
    return randomUUID();
  }

  nowIso(): string {
    return this.clockIso ?? new Date().toISOString();
  }
}
