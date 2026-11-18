import type {
  LeadFilterLog,
  LeadPayoutHistoryEntry,
  LeadStatusHistoryEntry,
  PostbackConfig,
  PostbackLog,
} from '@affluxa/shared';
import { getRuntimeIntegrationStore } from '@/lib/integration/runtime-store';

declare global {
  // eslint-disable-next-line no-var
  var __affluxaLeadFilterLogs: LeadFilterLog[] | undefined;
  // eslint-disable-next-line no-var
  var __affluxaPostbackConfigs: Map<string, PostbackConfig & { secret_value?: string | null }> | undefined;
  // eslint-disable-next-line no-var
  var __affluxaPostbackLogs: PostbackLog[] | undefined;
  // eslint-disable-next-line no-var
  var __affluxaTrackingLinks: Array<{
    id: string;
    affiliate_id: string;
    campaign_id: string;
    landing_page_id: string | null;
    base_url: string;
    generated_url: string;
    click_id: string;
    params: Record<string, string>;
    created_by: string | null;
    created_at: string;
  }> | undefined;
}

export function getLeadFilterLogs(): LeadFilterLog[] {
  // Prefer filter logs written by the M09 ingest pipeline (lead.filtered).
  const store = getRuntimeIntegrationStore();
  const fromIngest = store.filterLogs.map((row, index) => ({
    id: `filter-${row.lead_id}-${index}`,
    lead_id: row.lead_id,
    integration_id: row.integration_id,
    event_id: row.event_id,
    filter_reason: row.filter_reason,
    occurred_at: row.occurred_at,
    received_at: row.occurred_at,
    metadata: row.metadata ?? {},
  }));
  if (!globalThis.__affluxaLeadFilterLogs) {
    globalThis.__affluxaLeadFilterLogs = [];
  }
  return [...fromIngest, ...globalThis.__affluxaLeadFilterLogs];
}

export function getPostbackConfigStore() {
  if (!globalThis.__affluxaPostbackConfigs) {
    globalThis.__affluxaPostbackConfigs = new Map();
  }
  return globalThis.__affluxaPostbackConfigs;
}

export function getPostbackLogs(): PostbackLog[] {
  if (!globalThis.__affluxaPostbackLogs) {
    globalThis.__affluxaPostbackLogs = [];
  }
  return globalThis.__affluxaPostbackLogs;
}

export function getTrackingLinkStore() {
  if (!globalThis.__affluxaTrackingLinks) {
    globalThis.__affluxaTrackingLinks = [];
  }
  return globalThis.__affluxaTrackingLinks;
}

export function listRuntimeLeads() {
  const store = getRuntimeIntegrationStore();
  return [...store.leads.values()];
}

export function getRuntimeLead(id: string) {
  const store = getRuntimeIntegrationStore();
  for (const lead of store.leads.values()) {
    if (lead.id === id) return lead;
  }
  return null;
}

export function listRuntimeStatusHistory(leadId: string): LeadStatusHistoryEntry[] {
  const store = getRuntimeIntegrationStore();
  return store.statusHistory
    .filter((row) => row.lead_id === leadId)
    .map((row, index) => ({
      id: `status-${leadId}-${index}`,
      lead_id: row.lead_id,
      integration_id: row.integration_id,
      event_id: row.event_id,
      from_status: row.from_status,
      to_status: row.to_status,
      occurred_at: row.occurred_at,
      received_at: row.occurred_at,
    }))
    .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at));
}

export function listRuntimePayoutHistory(leadId: string): LeadPayoutHistoryEntry[] {
  const store = getRuntimeIntegrationStore();
  return store.payoutHistory
    .filter((row) => row.lead_id === leadId)
    .map((row, index) => ({
      id: `payout-${leadId}-${index}`,
      lead_id: row.lead_id,
      integration_id: row.integration_id,
      event_id: row.event_id,
      payout: row.payout,
      currency: row.currency,
      occurred_at: row.occurred_at,
      received_at: row.occurred_at,
    }))
    .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at));
}

export function resetLeadRuntimeStoresForTests(): void {
  globalThis.__affluxaLeadFilterLogs = [];
  globalThis.__affluxaPostbackConfigs = new Map();
  globalThis.__affluxaPostbackLogs = [];
  globalThis.__affluxaTrackingLinks = [];
}
