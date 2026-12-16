import { randomUUID } from 'node:crypto';
import {
  assertSettlementAmount,
  auditChangeMetadata,
  filterLeadsInMemory,
  parseLeadListFilters,
  safeDynamicFieldEntries,
  type LeadDetail,
  type LeadFilterLog,
  type LeadListFilters,
  type LeadListQuery,
  type LeadPayoutHistoryEntry,
  type LeadProjection,
  type LeadStatus,
  type LeadStatusHistoryEntry,
  type PageResult,
} from '@affluxa/shared';
import { affiliateIsHidden, affiliateListGate, resolvePartnerScope, retainAffiliateRows } from '@/lib/affiliates/partner-scope';
import { createClient } from '@/lib/supabase/server';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { createServiceClient } from '@/lib/supabase/service';
import { fireLeadPostbacks } from '@/lib/postbacks/fire-lead-postbacks';
import { getIngestStore, getRuntimeIntegrationStore } from '@/lib/integration/runtime-store';
import { mapLeadRow } from '@/lib/integration/supabase-integration-store';
import {
  getLeadFilterLogs,
  getRuntimeLead,
  listRuntimeLeads,
  listRuntimePayoutHistory,
  listRuntimeStatusHistory,
} from './lead-runtime-store';
import { leadPrimeGap, type LeadPrimeGap } from './lead-view';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

export type LeadDetailResult =
  | { ok: true; value: LeadDetail }
  | { ok: false; error: string; status?: number; gap?: LeadPrimeGap };

const MISSING_PRIME_REQUIREMENTS = 'These are the prime requirements which are missing.';

type DbDetail =
  | { state: 'detail'; value: LeadDetail }
  | { state: 'gap'; gap: LeadPrimeGap }
  | { state: 'absent' };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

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
      resource_type: 'lead',
      resource_id: resourceId,
      metadata,
    });
  } catch {
    // Live DB may be unavailable in agent/CI; audit best-effort.
  }
}

type LeadQuery = {
  eq: (column: string, value: string) => LeadQuery;
  ilike: (column: string, pattern: string) => LeadQuery;
  gte: (column: string, value: string) => LeadQuery;
  lte: (column: string, value: string) => LeadQuery;
  filter: (column: string, operator: string, value: string) => LeadQuery;
  or: (filters: string) => LeadQuery;
  order: (column: string, options: { ascending: boolean; nullsFirst?: boolean }) => LeadQuery;
  range: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null; count: number | null }>;
  limit: (count: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

function applyLeadFilters<T extends LeadQuery>(builder: T, query: LeadListQuery): T {
  let next = builder;
  if (query.status) next = next.eq('status', query.status) as T;
  if (query.campaign_id) next = next.eq('campaign_id', query.campaign_id) as T;
  if (query.affiliate_id) next = next.eq('affiliate_id', query.affiliate_id) as T;
  if (query.integration_id) next = next.eq('integration_id', query.integration_id) as T;
  if (query.region) next = next.ilike('region', query.region) as T;
  if (query.country) next = next.eq('country', query.country) as T;
  if (query.external_lead_id) {
    next = next.ilike('external_lead_id', `%${query.external_lead_id}%`) as T;
  }
  if (query.from) next = next.gte('source_occurred_at', query.from) as T;
  if (query.to) next = next.lte('source_occurred_at', query.to) as T;
  if (query.click_id) {
    next = next.filter('tracking->>click_id', 'ilike', `%${query.click_id}%`) as T;
  }
  if (query.q) {
    const pattern = `"%${query.q.replace(/"/g, '')}%"`;
    const columns = [
      'external_lead_id',
      'campaign_external_id',
      'affiliate_external_id',
      'region',
      'country',
      'filter_reason',
      'id',
      'tracking->>click_id',
      'tracking->>subid',
      'tracking->>subid1',
    ];
    next = next.or(columns.map((column) => `${column}.ilike.${pattern}`).join(',')) as T;
  }
  return next;
}

function pageOf(query: LeadListQuery, rows: Record<string, unknown>[], total: number): PageResult<LeadProjection> {
  const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
  const page = Math.min(query.page, totalPages);
  return {
    items: rows.map(mapLeadRow),
    page,
    pageSize: query.pageSize,
    total,
    totalPages,
  };
}

async function listLeadsFromDb(
  query: LeadListQuery,
): Promise<PageResult<LeadProjection> | null> {
  if (!hasServiceRoleConfigured()) return null;
  try {
    const gate = affiliateListGate(await resolvePartnerScope(), query.affiliate_id);
    if (gate.kind === 'empty') return filterLeadsInMemory([], query);
    const supabase = createServiceClient();
    let builder = supabase.from('leads').select('*').is('deleted_at', null).limit(50_000);
    if (query.status) builder = builder.eq('status', query.status);
    if (query.campaign_id) builder = builder.eq('campaign_id', query.campaign_id);
    if (gate.kind === 'eq') builder = builder.eq('affiliate_id', gate.id);
    if (gate.kind === 'in') builder = builder.in('affiliate_id', gate.ids);
    if (query.integration_id) {
      builder = builder.eq('integration_id', query.integration_id);
    }
    if (query.region) builder = builder.ilike('region', query.region);
    if (query.country) builder = builder.eq('country', query.country);
    if (query.external_lead_id) {
      builder = builder.ilike('external_lead_id', `%${query.external_lead_id}%`);
    }
    if (query.from) {
      builder = builder.gte('source_occurred_at', query.from);
    }
    if (query.to) {
      builder = builder.lte('source_occurred_at', query.to);
    }

    // The paged filter can miss a PostgREST operator. The scan keeps the old result.
    const scanned = await applyLeadFilters(
      supabase.from('leads').select('*').is('deleted_at', null).limit(50_000) as unknown as LeadQuery,
      query,
    ).limit(50_000);
    if (scanned.error || !Array.isArray(scanned.data)) return null;
    return filterLeadsInMemory((scanned.data as Record<string, unknown>[]).map(mapLeadRow), query);
  } catch {
    return null;
  }
}

function missingRequirements(lead: LeadProjection): LeadDetailResult {
  return {
    ok: false,
    status: 422,
    error: MISSING_PRIME_REQUIREMENTS,
    gap: leadPrimeGap(lead),
  };
}

async function getLeadDetailFromDb(id: string): Promise<DbDetail> {
  if (!hasServiceRoleConfigured()) return { state: 'absent' };
  try {
    const supabase = createServiceClient();
    const { data: leadRow, error } = await supabase
      .from('leads')
      .select('*')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();
    if (error || !leadRow) return { state: 'absent' };

    const lead = mapLeadRow(leadRow as Record<string, unknown>);
    if (await affiliateIsHidden(lead.affiliate_id)) {
      // Unassigned leads have no partner to scope. Another partner's lead stays hidden.
      if (!lead.affiliate_id) return { state: 'gap', gap: leadPrimeGap(lead) };
      return { state: 'absent' };
    }
    const [statusRes, payoutRes, filterRes] = await Promise.all([
      supabase
        .from('lead_status_history')
        .select('*')
        .eq('lead_id', id)
        .order('occurred_at', { ascending: false }),
      supabase
        .from('lead_payout_history')
        .select('*')
        .eq('lead_id', id)
        .order('occurred_at', { ascending: false }),
      supabase
        .from('lead_filter_logs')
        .select('*')
        .eq('lead_id', id)
        .order('occurred_at', { ascending: false }),
    ]);

    const status_history: LeadStatusHistoryEntry[] = (statusRes.data ?? []).map(
      (row) => ({
        id: String(row.id),
        lead_id: String(row.lead_id),
        integration_id: String(row.integration_id),
        event_id: String(row.event_id),
        from_status: (row.from_status as LeadStatus | null) ?? null,
        to_status: row.to_status as LeadStatus,
        occurred_at: String(row.occurred_at),
        received_at: String(row.received_at),
      }),
    );
    const payout_history: LeadPayoutHistoryEntry[] = (payoutRes.data ?? []).map(
      (row) => ({
        id: String(row.id),
        lead_id: String(row.lead_id),
        integration_id: String(row.integration_id),
        event_id: String(row.event_id),
        payout: Number(row.payout),
        currency: row.currency == null ? null : String(row.currency),
        occurred_at: String(row.occurred_at),
        received_at: String(row.received_at),
      }),
    );
    const filter_logs: LeadFilterLog[] = (filterRes.data ?? []).map((row) => ({
      id: String(row.id),
      lead_id: String(row.lead_id),
      integration_id: String(row.integration_id),
      event_id: String(row.event_id),
      filter_reason: String(row.filter_reason),
      occurred_at: String(row.occurred_at),
      received_at: String(row.received_at),
      metadata:
        row.metadata && typeof row.metadata === 'object'
          ? (row.metadata as Record<string, unknown>)
          : {},
    }));

    return {
      state: 'detail',
      value: {
        ...lead,
        status_history,
        payout_history,
        filter_logs,
      },
    };
  } catch {
    return { state: 'absent' };
  }
}

export async function listLeads(
  filters?: LeadListFilters,
): Promise<ServiceResult<PageResult<LeadProjection>>> {
  const parsed = parseLeadListFilters(filters);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }
  const fromDb = await listLeadsFromDb(parsed.value);
  if (fromDb) {
    return { ok: true, value: fromDb };
  }
  const scope = await resolvePartnerScope();
  const page = filterLeadsInMemory(
    retainAffiliateRows(scope, listRuntimeLeads(), (lead) => lead.affiliate_id),
    parsed.value,
  );
  return { ok: true, value: page };
}

export async function getLeadDetail(
  id: string,
  actorId?: string,
): Promise<LeadDetailResult> {
  if (!isUuid(id)) {
    return { ok: false, error: 'Lead not found.', status: 404 };
  }

  const fromDb = await getLeadDetailFromDb(id);
  if (fromDb.state === 'gap') {
    return { ok: false, status: 422, error: MISSING_PRIME_REQUIREMENTS, gap: fromDb.gap };
  }
  if (fromDb.state === 'detail') {
    if (actorId) {
      await writeAudit(actorId, 'lead.view', id, auditChangeMetadata(null, null, {
        external_lead_id: fromDb.value.external_lead_id,
        viewed_fields: Object.keys(fromDb.value.fields).join(', '),
      }));
    }
    return { ok: true, value: fromDb.value };
  }

  const lead = getRuntimeLead(id);
  if (!lead) {
    return { ok: false, error: 'Lead not found.', status: 404 };
  }
  if (await affiliateIsHidden(lead.affiliate_id)) {
    if (!lead.affiliate_id) return missingRequirements(lead);
    return { ok: false, error: 'Lead not found.', status: 404 };
  }

  if (actorId) {
    await writeAudit(actorId, 'lead.view', id, auditChangeMetadata(null, null, {
      external_lead_id: lead.external_lead_id,
      viewed_fields: Object.keys(lead.fields).join(', '),
    }));
  }

  return {
    ok: true,
    value: {
      ...lead,
      status_history: listRuntimeStatusHistory(id),
      payout_history: listRuntimePayoutHistory(id),
      filter_logs: getLeadFilterLogs().filter((row) => row.lead_id === id),
    },
  };
}

export function leadDynamicFieldsForUi(lead: LeadProjection) {
  return safeDynamicFieldEntries(lead.fields);
}

/** Affluxa lead id for each CRM external id. The newest lead wins when several share one external id. */
export async function leadIdsByExternalId(externalIds: readonly string[]): Promise<Map<string, string>> {
  const wanted = [...new Set(externalIds.map((id) => id.trim()).filter(Boolean))];
  const map = new Map<string, string>();
  if (!wanted.length) return map;
  const scope = await resolvePartnerScope();

  if (hasServiceRoleConfigured()) {
    try {
      const { data, error } = await createServiceClient()
        .from('leads')
        .select('id, external_lead_id, affiliate_id, updated_at')
        .in('external_lead_id', wanted)
        .is('deleted_at', null);
      if (!error && data) {
        const rows = retainAffiliateRows(
          scope,
          data.map((row) => ({
            id: String(row.id),
            external_lead_id: String(row.external_lead_id ?? ''),
            affiliate_id: row.affiliate_id == null ? null : String(row.affiliate_id),
            updated_at: String(row.updated_at ?? ''),
          })),
          (row) => row.affiliate_id,
        ).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
        for (const row of rows) {
          if (row.external_lead_id && !map.has(row.external_lead_id)) map.set(row.external_lead_id, row.id);
        }
        return map;
      }
    } catch {
      // Fall through to the in-memory leads.
    }
  }

  const leads = retainAffiliateRows(scope, listRuntimeLeads(), (lead) => lead.affiliate_id)
    .filter((lead) => wanted.includes(lead.external_lead_id))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  for (const lead of leads) {
    if (!map.has(lead.external_lead_id)) map.set(lead.external_lead_id, lead.id);
  }
  return map;
}

const PAYOUT_NOTE_MAX = 500;

export type LeadPayoutUpdate = {
  payout: string;
  currency: string;
  note: string;
};

/** Admin correction: replace the lead payout and append the logs that reporting reads. */
export async function updateLeadPayout(
  id: string,
  input: LeadPayoutUpdate,
  actorId: string,
): Promise<ServiceResult<{ payout: number; currency: string }>> {
  if (!isUuid(id)) {
    return { ok: false, error: 'Lead not found.', status: 404 };
  }
  const lead = await loadLeadForUpdate(id);
  if (!lead) {
    return { ok: false, error: 'Lead not found.', status: 404 };
  }

  const amount = Number(String(input.payout ?? '').trim());
  if (!Number.isFinite(amount) || amount < 0 || amount > 9_999_999_999.99) {
    return { ok: false, error: 'Payout must be a non-negative amount.', status: 422 };
  }
  let payout: number;
  try {
    payout = assertSettlementAmount(amount);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Payout must be a non-negative amount.',
      status: 422,
    };
  }

  const currencyRaw = String(input.currency ?? '').trim().toUpperCase();
  const currency = currencyRaw || lead.currency || 'USD';
  if (!/^[A-Z]{3}$/.test(currency)) {
    return { ok: false, error: 'Currency must be a 3-letter code.', status: 422 };
  }

  const note = String(input.note ?? '').trim().slice(0, PAYOUT_NOTE_MAX);
  if (lead.payout === payout && (lead.currency ?? 'USD') === currency) {
    return { ok: false, error: 'Payout is already that amount.', status: 422 };
  }

  const now = new Date().toISOString();
  const eventId = `admin-payout-${randomUUID()}`;
  const next: LeadProjection = {
    ...lead,
    payout,
    currency,
    last_event_id: eventId,
    last_event_occurred_at: now,
    updated_at: now,
  };

  try {
    const store = getIngestStore();
    await store.upsertLead(next);
    await store.appendPayoutHistory({
      lead_id: next.id,
      integration_id: next.integration_id,
      event_id: eventId,
      payout,
      currency,
      occurred_at: now,
    });
    await store.saveEvent({
      integration_id: next.integration_id,
      event_id: eventId,
      event_type: 'lead.payout_updated',
      external_lead_id: next.external_lead_id,
      occurred_at: now,
      received_at: now,
      payload_redacted: {
        source: 'admin',
        actor_id: actorId,
        previous_payout: lead.payout,
        previous_currency: lead.currency,
        payout,
        currency,
        note: note || null,
      },
      side_effects: { payout: 'updated' },
    });
    const runtime = getRuntimeIntegrationStore();
    for (const [key, row] of runtime.leads) {
      if (row.id === next.id && key !== `${next.integration_id}:${next.external_lead_id}`) {
        runtime.leads.delete(key);
      }
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Could not update payout.',
      status: 500,
    };
  }

  await writeAudit(actorId, 'lead.payout.update', id, auditChangeMetadata(
    { payout: lead.payout, currency: lead.currency },
    { payout, currency },
    {
      external_lead_id: lead.external_lead_id,
      event_id: eventId,
      ...(note ? { note } : {}),
    },
  ));

  try {
    await fireLeadPostbacks({
      event_type: 'lead.payout_updated',
      event_id: eventId,
      external_lead_id: next.external_lead_id,
      status: next.status,
      click_id: next.tracking.click_id ?? null,
      payout,
      currency,
      occurred_at: now,
      tracking: next.tracking,
    });
  } catch {
    // The payout is already stored. A postback failure must not roll it back.
  }

  return { ok: true, value: { payout, currency } };
}

async function loadLeadForUpdate(id: string): Promise<LeadProjection | null> {
  if (hasServiceRoleConfigured()) {
    const fromDb = await getLeadDetailFromDb(id);
    return fromDb.state === 'detail' ? fromDb.value : null;
  }
  const lead = getRuntimeLead(id);
  if (!lead || (await affiliateIsHidden(lead.affiliate_id))) return null;
  return lead;
}
