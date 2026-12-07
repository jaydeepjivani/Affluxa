/**
 * M08 analytics service — admin dashboard, reports, exports.
 * Best-effort DB hydrate for leads; falls back to in-memory stores (ADR-042).
 */

import {
  AFFILIATE_METRIC_PERIODS,
  assertExportAccess,
  buildAdminDashboard,
  buildAffiliateAggregateReport,
  buildCsv,
  buildFinanceReport,
  buildTrackingReport,
  buildWhatsAppReport,
  businessDateForTimezone,
  DASHBOARD_EXPORT_COLUMNS,
  flattenDashboardTotals,
  getRotatorMemoryStore,
  inBounds,
  isAffiliateMetricPeriod,
  isExportReportType,
  periodBounds,
  REPORTING_METRIC_CATALOG,
  resolveReportingTimezone,
  sanitizeReportPayload,
  SCHEDULED_REPORTS_APPROVED,
  type AdminDashboardSummary,
  type AffiliateMetricPeriod,
  type AppRole,
  type ExportReportType,
  type FinanceReportSummary,
  type LeadProjection,
  type Permission,
  type TrackingReportSummary,
  type WhatsAppReportSummary,
} from '@affluxa/shared';
import { affiliateIsHidden, resolvePartnerScope, retainAffiliateRows } from '@/lib/affiliates/partner-scope';
import { listRuntimeLeads, getPostbackLogs } from '@/lib/leads/lead-runtime-store';
import { dbCountPostbackOutcomes } from '@/lib/postbacks/supabase-postback-repository';
import { zonedInputToUtcMs } from '@/lib/activity/activity-log';
import {
  aggregatePerformance,
  entityLabel,
  isPerformanceBreakdown,
  isSubidField,
  type PerformanceBreakdown,
  type PerformanceClick,
  type PerformanceGroup,
  type PerformanceLead,
  type PerformanceMetrics,
  type PerformanceNames,
  type SubidField,
} from '@/lib/analytics/performance-report';
import { getFinanceRuntimeStore } from '@/lib/finance/runtime-store';
import { dbListInvoices } from '@/lib/finance/supabase-finance-repository';
import { getWhatsAppRuntimeStore } from '@/lib/whatsapp/runtime-store';
import { dbWhatsAppReportSources } from '@/lib/whatsapp/supabase-whatsapp-repository';
import { getAffiliatePortalStore } from '@/lib/affiliate-portal/portal-runtime-store';
import { getRuntimeIntegrationStore } from '@/lib/integration/runtime-store';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { createServiceClient } from '@/lib/supabase/service';
import { dbPlatformRotatorRollup } from '@/lib/rotators/supabase-rotator-repository';
import { domainClickBreakdown } from '@/lib/tracking-domains/click-stats';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

function resolvePeriod(raw: string | null | undefined): AffiliateMetricPeriod {
  return isAffiliateMetricPeriod(raw) ? raw : 'daily';
}

/**
 * Prefer live leads table via service role when configured.
 * Falls back to integration/runtime memory leads (ADR-042).
 */
const LEAD_HYDRATE_MS = 20_000;
let leadHydratedAt = 0;

/** Test hook. Production hydration is reused briefly so period changes do not reload every lead. */
export function resetAnalyticsLeadHydrationForTests(): void {
  leadHydratedAt = 0;
}

export async function hydrateLeadsForAnalytics(): Promise<'db' | 'memory'> {
  if (!hasServiceRoleConfigured()) return 'memory';
  if (leadHydratedAt > Date.now() - LEAD_HYDRATE_MS && getRuntimeIntegrationStore().leads.size > 0) {
    return 'db';
  }
  try {
    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from('leads')
      .select(
        'id, integration_id, external_lead_id, affiliate_id, campaign_id, status, payout, currency, tracking, source_occurred_at, accepted_at, sold_at, created_at, updated_at, metadata, region, country, filter_reason, campaign_external_id, affiliate_external_id, last_event_id, last_event_occurred_at',
      )
      .is('deleted_at', null)
      .limit(50_000);
    if (error || !data || data.length === 0) return 'memory';
    const store = getRuntimeIntegrationStore();
    for (const row of data as LeadProjection[]) {
      const key = `${row.integration_id}:${row.external_lead_id}`;
      store.leads.set(key, {
        ...row,
        tracking: row.tracking ?? {},
        fields: {},
        metadata: row.metadata ?? {},
      });
    }
    leadHydratedAt = Date.now();
    return 'db';
  } catch {
    return 'memory';
  }
}

/** Inclusive business dates covered by period bounds (end is exclusive). */
function businessDateRange(
  bounds: { start: string | null; end: string | null },
  timezone: string,
): { fromDate: string | null; toDate: string | null } {
  const fromDate = bounds.start ? businessDateForTimezone(bounds.start, timezone) : null;
  const toDate = bounds.end
    ? businessDateForTimezone(new Date(Date.parse(bounds.end) - 1).toISOString(), timezone)
    : null;
  return { fromDate, toDate };
}

/**
 * Clicks for the selected period.
 * Live mode reads rotator_clicks / rotator_daily_stats. The memory store is only the
 * fallback: hydrating rotators from the database resets that store and drops its clicks.
 */
async function platformRotatorRollup(
  timezone: string,
  bounds: { start: string | null; end: string | null },
  affiliateIds?: string[],
) {
  const { fromDate, toDate } = businessDateRange(bounds, timezone);
  const date = toDate ?? fromDate ?? businessDateForTimezone(new Date().toISOString(), timezone);
  const allowed = affiliateIds ? new Set(affiliateIds) : null;

  if (hasServiceRoleConfigured()) {
    const fromDb = await dbPlatformRotatorRollup({
      start: bounds.start,
      end: bounds.end,
      fromDate,
      toDate,
      affiliateIds,
    });
    if (fromDb) return { ...fromDb, business_date: date };
  }

  const store = getRotatorMemoryStore();
  let total_clicks = 0;
  let fallback_clicks = 0;
  for (const click of store.clicks) {
    if (!inBounds(click.created_at, bounds.start, bounds.end)) continue;
    if (allowed && (!click.affiliate_id || !allowed.has(click.affiliate_id))) continue;
    total_clicks += 1;
    if (click.is_fallback) fallback_clicks += 1;
  }
  let total_accepted = 0;
  let total_sold = 0;
  if (allowed) {
    return { total_clicks, total_accepted, total_sold, fallback_clicks, business_date: date };
  }
  if (fromDate && toDate && fromDate === toDate) {
    for (const rotator of store.rotators.values()) {
      const summary = store.analytics(rotator.id, fromDate);
      if (!summary) continue;
      total_accepted += summary.total_accepted;
      total_sold += summary.total_sold;
    }
  }
  return { total_clicks, total_accepted, total_sold, fallback_clicks, business_date: date };
}

export function listMetricCatalog() {
  return {
    ok: true as const,
    value: {
      metrics: REPORTING_METRIC_CATALOG,
      periods: AFFILIATE_METRIC_PERIODS,
      scheduled_reports_approved: SCHEDULED_REPORTS_APPROVED,
      rotator_scope_note:
        'Rotator clicks roll up from stored click rows for the selected reporting period.',
      currency_note:
        'Multi-currency payouts are summed without FX conversion; invoice currency remains authoritative per record.',
    },
  };
}

const ANALYTICS_LEAD_COLUMNS =
  'id, integration_id, external_lead_id, affiliate_id, campaign_id, status, payout, currency, source_occurred_at, accepted_at, sold_at, created_at, tracking';

function quotedInstant(value: string): string {
  return `"${value.replace(/"/g, '')}"`;
}

/**
 * Leads for one report. A dated period asks the database for rows that might
 * fall inside it, then the existing aggregator applies the exact bounds.
 * Memory rows stay in the result so tests and the runtime store still count.
 */
async function leadsForAnalytics(
  bounds: { start: string | null; end: string | null },
  affiliateIds?: string[],
): Promise<LeadProjection[]> {
  const memory = listRuntimeLeads().filter((lead) => {
    if (!affiliateIds) return true;
    return lead.affiliate_id != null && affiliateIds.includes(lead.affiliate_id);
  });
  if (!hasServiceRoleConfigured()) return memory;
  try {
    const supabase = createServiceClient();
    let query = supabase.from('leads').select(ANALYTICS_LEAD_COLUMNS).is('deleted_at', null);
    if (affiliateIds && affiliateIds.length > 0) query = query.in('affiliate_id', affiliateIds);
    if (affiliateIds && affiliateIds.length === 0) return memory;
    if (bounds.start) {
      const start = quotedInstant(bounds.start);
      query = query.or(
        ['source_occurred_at', 'accepted_at', 'sold_at', 'created_at']
          .map((column) => `${column}.gte.${start}`)
          .join(','),
      );
    }
    const { data, error } = await query.limit(50_000);
    if (error || !data) return memory;
    const merged = new Map<string, LeadProjection>();
    for (const lead of memory) merged.set(`${lead.integration_id}:${lead.external_lead_id}`, lead);
    for (const row of data as LeadProjection[]) {
      const lead: LeadProjection = {
        ...row,
        tracking: row.tracking ?? {},
        fields: {},
        metadata: row.metadata ?? {},
      };
      merged.set(`${lead.integration_id}:${lead.external_lead_id}`, lead);
    }
    return [...merged.values()];
  } catch {
    return memory;
  }
}

export async function getAdminDashboardSummary(options?: {
  period?: string | null;
  timezone?: string;
}): Promise<ServiceResult<AdminDashboardSummary>> {
  const scope = await resolvePartnerScope();
  const portal = getAffiliatePortalStore();
  const timezone = resolveReportingTimezone(
    options?.timezone ?? portal.timezone,
  );
  const period = resolvePeriod(options?.period);
  const bounds = periodBounds(period, timezone);
  const leads = retainAffiliateRows(
    scope,
    await leadsForAnalytics(bounds, scope.mode === 'assigned' ? scope.affiliateIds : undefined),
    (lead) => lead.affiliate_id,
  );
  const affiliateIds = scope.mode === 'assigned' ? scope.affiliateIds : undefined;
  const [invoices, whatsappSources] = await Promise.all([
    invoicesForReport(affiliateIds),
    whatsappForReport(bounds, affiliateIds),
  ]);
  const whatsapp = buildWhatsAppReport({
    queue: retainAffiliateRows(scope, whatsappSources.queue, (item) => item.affiliate_id),
    logs: retainAffiliateRows(scope, whatsappSources.logs, (log) => log.affiliate_id),
    period_start: bounds.start,
    period_end: bounds.end,
  });
  const rotator = await platformRotatorRollup(
    timezone,
    bounds,
    scope.mode === 'assigned' ? scope.affiliateIds : undefined,
  );

  const summary = buildAdminDashboard({
    period,
    timezone,
    currency: portal.currency,
    leads,
    rotator,
    invoices: retainAffiliateRows(scope, invoices, (invoice) => invoice.affiliate_id),
    whatsapp,
  });

  const privacy = sanitizeReportPayload(
    summary as unknown as Record<string, unknown>,
  );
  if (!privacy.ok) {
    return { ok: false, error: privacy.error, status: 500 };
  }
  return { ok: true, value: summary };
}

export async function getAffiliateReport(input: {
  affiliate_id: string;
  period?: string | null;
  timezone?: string;
}): Promise<ServiceResult<ReturnType<typeof buildAffiliateAggregateReport>>> {
  if (!input.affiliate_id) {
    return { ok: false, error: 'affiliate_id is required.', status: 400 };
  }
  if (await affiliateIsHidden(input.affiliate_id)) {
    return { ok: false, error: 'Affiliate not found.', status: 404 };
  }
  const portal = getAffiliatePortalStore();
  const period = resolvePeriod(input.period);
  const timezone = resolveReportingTimezone(input.timezone ?? portal.timezone);
  const report = buildAffiliateAggregateReport({
    affiliate_id: input.affiliate_id,
    period,
    timezone,
    currency: portal.currency,
    leads: await leadsForAnalytics(periodBounds(period, timezone), [input.affiliate_id]),
  });
  if (!report.privacy_ok) {
    return { ok: false, error: 'Aggregate privacy check failed.', status: 500 };
  }
  return { ok: true, value: report };
}

export async function getTrackingAnalyticsReport(options?: {
  rotator_id?: string;
  business_date?: string;
  timezone?: string;
  period?: string | null;
}): Promise<ServiceResult<TrackingReportSummary>> {
  const scope = await resolvePartnerScope();
  const portal = getAffiliatePortalStore();
  const timezone = resolveReportingTimezone(
    options?.timezone ?? portal.timezone,
  );
  const period = resolvePeriod(options?.period);
  const bounds = periodBounds(period, timezone);
  const affiliateIds = scope.mode === 'assigned' ? scope.affiliateIds : undefined;
  const rotatorStore = getRotatorMemoryStore();
  let rotatorAnalytics = null;
  if (options?.rotator_id) {
    const date =
      options.business_date ||
      businessDateForTimezone(new Date().toISOString(), timezone);
    rotatorAnalytics = rotatorStore.analytics(options.rotator_id, date);
  } else {
    const rollup = await platformRotatorRollup(timezone, bounds, affiliateIds);
    rotatorAnalytics = {
      rotator_id: 'platform',
      business_date: rollup.business_date,
      timezone,
      total_clicks: rollup.total_clicks,
      total_accepted: rollup.total_accepted,
      total_sold: rollup.total_sold,
      fallback_clicks: rollup.fallback_clicks,
      conversion_rate:
        rollup.total_clicks > 0
          ? rollup.total_accepted / rollup.total_clicks
          : null,
      destinations: [],
    };
  }

  const logs = retainAffiliateRows(scope, getPostbackLogs(), (log) => log.affiliate_id).filter((log) =>
    inBounds(log.created_at, bounds.start, bounds.end),
  );
  const report = buildTrackingReport({
    timezone,
    period_start: bounds.start,
    period_end: bounds.end,
    postbackLogs: logs,
    rotatorAnalytics,
    domainClicks: await domainClickBreakdown(bounds, affiliateIds),
  });
  const fromDb = await loadPostbackCounts(bounds, affiliateIds);
  if (!fromDb) return { ok: true, value: report };
  const denom = fromDb.success + fromDb.failed;
  return {
    ok: true,
    value: {
      ...report,
      postbacks: {
        ...fromDb,
        success_rate: denom === 0 ? null : fromDb.success / denom,
      },
    },
  };
}

async function loadPostbackCounts(
  bounds: { start: string | null; end: string | null },
  affiliateIds?: string[],
) {
  if (!hasServiceRoleConfigured()) return null;
  return dbCountPostbackOutcomes({ start: bounds.start, end: bounds.end, affiliateIds });
}

export type PerformanceReport = {
  timezone: string;
  currency: string;
  breakdown: PerformanceBreakdown;
  period_start: string | null;
  period_end: string | null;
  range: 'period' | 'custom';
  totals: PerformanceMetrics;
  groups: PerformanceGroup[];
  truncated: boolean;
};

/**
 * Clicks, leads and payout for one breakdown.
 * `from` / `to` are datetime-local values in the reporting timezone and replace the period.
 */
export async function getPerformanceReport(options?: {
  timezone?: string;
  period?: string | null;
  from?: string | null;
  to?: string | null;
  breakdown?: string | null;
  subid?: string | null;
}): Promise<ServiceResult<PerformanceReport>> {
  const scope = await resolvePartnerScope();
  const portal = getAffiliatePortalStore();
  const timezone = resolveReportingTimezone(options?.timezone ?? portal.timezone);
  const period = resolvePeriod(options?.period);
  const custom = customBounds(options?.from, options?.to, timezone);
  const bounds = custom ?? periodBounds(period, timezone);
  const affiliateIds = scope.mode === 'assigned' ? scope.affiliateIds : undefined;
  const breakdown = isPerformanceBreakdown(options?.breakdown) ? options.breakdown : 'campaign';
  const subidField: SubidField = isSubidField(options?.subid) ? options.subid : 'subid2';
  const [loadedClicks, loadedLeads] = await Promise.all([
    loadPerformanceClicks(bounds, affiliateIds),
    loadPerformanceLeads(bounds, affiliateIds),
  ]);
  const leads = attributePerformanceLeads(loadedLeads.rows, loadedClicks.rows);
  const names = await loadPerformanceNames(loadedClicks.rows, leads);
  const aggregated = aggregatePerformance({
    breakdown,
    clicks: loadedClicks.rows,
    leads,
    names,
    subidField,
  });
  return {
    ok: true,
    value: {
      timezone,
      currency: portal.currency || 'USD',
      breakdown,
      period_start: bounds.start,
      period_end: bounds.end,
      range: custom ? 'custom' : 'period',
      totals: aggregated.totals,
      groups: aggregated.groups,
      truncated: loadedClicks.truncated || loadedLeads.truncated,
    },
  };
}

function customBounds(
  from: string | null | undefined,
  to: string | null | undefined,
  timezone: string,
): { start: string | null; end: string | null } | null {
  const fromText = from?.trim() ?? '';
  const toText = to?.trim() ?? '';
  if (!fromText && !toText) return null;
  const startMs = fromText ? zonedInputToUtcMs(fromText, timezone, 'from') : null;
  const endMs = toText ? zonedInputToUtcMs(toText, timezone, 'to') : null;
  if (startMs == null && endMs == null) return null;
  return {
    start: startMs == null ? null : new Date(startMs).toISOString(),
    end: endMs == null ? null : new Date(endMs + 1).toISOString(),
  };
}

const PERFORMANCE_ROW_LIMIT = 50_000;

async function loadPerformanceClicks(
  bounds: { start: string | null; end: string | null },
  affiliateIds?: string[],
): Promise<{ rows: PerformanceClick[]; truncated: boolean }> {
  const allowed = affiliateIds ? new Set(affiliateIds) : null;
  const memory = getRotatorMemoryStore().clicks
    .filter((click) => inBounds(click.created_at, bounds.start, bounds.end))
    .filter((click) => !allowed || (click.affiliate_id != null && allowed.has(click.affiliate_id)))
    .map(toPerformanceClick);
  if (!hasServiceRoleConfigured()) return { rows: memory, truncated: false };
  if (affiliateIds && affiliateIds.length === 0) return { rows: [], truncated: false };
  try {
    const supabase = createServiceClient();
    let query = supabase
      .from('rotator_clicks')
      .select('click_id, campaign_id, affiliate_id, rotator_id, destination_id, subid1, subid2, subid3, created_at')
      .limit(PERFORMANCE_ROW_LIMIT);
    if (affiliateIds?.length) query = query.in('affiliate_id', affiliateIds);
    if (bounds.start) query = query.gte('created_at', bounds.start);
    if (bounds.end) query = query.lt('created_at', bounds.end);
    const { data, error } = await query;
    if (error || !data) return { rows: memory, truncated: false };
    const merged = new Map<string, PerformanceClick>();
    for (const click of memory) merged.set(click.click_id, click);
    for (const row of data as Array<Record<string, unknown>>) {
      const click = toPerformanceClick({
        click_id: String(row.click_id ?? ''),
        campaign_id: row.campaign_id == null ? null : String(row.campaign_id),
        affiliate_id: row.affiliate_id == null ? null : String(row.affiliate_id),
        rotator_id: row.rotator_id == null ? null : String(row.rotator_id),
        destination_id: row.destination_id == null ? null : String(row.destination_id),
        subid1: row.subid1 == null ? null : String(row.subid1),
        subid2: row.subid2 == null ? null : String(row.subid2),
        subid3: row.subid3 == null ? null : String(row.subid3),
        created_at: String(row.created_at ?? ''),
      });
      if (click.click_id) merged.set(click.click_id, click);
    }
    return { rows: [...merged.values()], truncated: data.length >= PERFORMANCE_ROW_LIMIT };
  } catch {
    return { rows: memory, truncated: false };
  }
}

function toPerformanceClick(click: {
  click_id: string;
  campaign_id: string | null;
  affiliate_id: string | null;
  rotator_id: string | null;
  destination_id: string | null;
  subid1?: string | null;
  subid2?: string | null;
  subid3?: string | null;
  created_at: string;
}): PerformanceClick {
  return {
    click_id: click.click_id,
    campaign_id: click.campaign_id,
    affiliate_id: click.affiliate_id,
    rotator_id: click.rotator_id,
    destination_id: click.destination_id,
    subid1: click.subid1 ?? null,
    subid2: click.subid2 ?? null,
    subid3: click.subid3 ?? null,
    created_at: click.created_at,
  };
}

const PERFORMANCE_LEAD_COLUMNS =
  'id, integration_id, external_lead_id, campaign_id, affiliate_id, status, payout, tracking, fields, source_occurred_at, accepted_at, sold_at, created_at';

async function loadPerformanceLeads(
  bounds: { start: string | null; end: string | null },
  affiliateIds?: string[],
): Promise<{ rows: PerformanceLead[]; truncated: boolean }> {
  const allowed = affiliateIds ? new Set(affiliateIds) : null;
  const memory = listRuntimeLeads()
    .filter((lead) => !allowed || (lead.affiliate_id != null && allowed.has(lead.affiliate_id)))
    .map((lead) => ({ key: `${lead.integration_id}:${lead.external_lead_id}`, row: toPerformanceLead(lead) }))
    .filter((lead) => inBounds(lead.row.occurred_at, bounds.start, bounds.end));
  if (!hasServiceRoleConfigured()) return { rows: memory.map((lead) => lead.row), truncated: false };
  if (affiliateIds && affiliateIds.length === 0) return { rows: [], truncated: false };
  try {
    const supabase = createServiceClient();
    let query = supabase.from('leads').select(PERFORMANCE_LEAD_COLUMNS).is('deleted_at', null).limit(PERFORMANCE_ROW_LIMIT);
    if (affiliateIds?.length) query = query.in('affiliate_id', affiliateIds);
    if (bounds.start) {
      const start = quotedInstant(bounds.start);
      query = query.or(
        ['source_occurred_at', 'accepted_at', 'sold_at', 'created_at'].map((column) => `${column}.gte.${start}`).join(','),
      );
    }
    const { data, error } = await query;
    if (error || !data) return { rows: memory.map((lead) => lead.row), truncated: false };
    const merged = new Map<string, PerformanceLead>();
    for (const lead of memory) merged.set(lead.key, lead.row);
    for (const row of data as LeadProjection[]) {
      const lead = toPerformanceLead({
        ...row,
        tracking: (row.tracking ?? {}) as LeadProjection['tracking'],
        fields: (row as LeadProjection & { fields?: Record<string, unknown> }).fields ?? {},
      });
      if (!inBounds(lead.occurred_at, bounds.start, bounds.end)) continue;
      const key = `${row.integration_id}:${row.external_lead_id}`;
      merged.set(key, lead);
    }
    return { rows: [...merged.values()], truncated: data.length >= PERFORMANCE_ROW_LIMIT };
  } catch {
    return { rows: memory.map((lead) => lead.row), truncated: false };
  }
}

/** Fill a missing lead campaign or affiliate from the click already loaded for this report. */
function attributePerformanceLeads(leads: PerformanceLead[], clicks: PerformanceClick[]): PerformanceLead[] {
  const byClick = new Map(clicks.map((click) => [click.click_id, click]));
  return leads.map((lead) => {
    if (!lead.click_id) return lead;
    const click = byClick.get(lead.click_id);
    if (!click) return lead;
    return {
      ...lead,
      campaign_id: lead.campaign_id ?? click.campaign_id,
      affiliate_id: lead.affiliate_id ?? click.affiliate_id,
      rotator_id: lead.rotator_id ?? click.rotator_id,
      destination_id: lead.destination_id ?? click.destination_id,
      subid1: lead.subid1 ?? click.subid1,
      subid2: lead.subid2 ?? click.subid2,
      subid3: lead.subid3 ?? click.subid3,
    };
  });
}

function toPerformanceLead(lead: {
  campaign_id: string | null;
  affiliate_id: string | null;
  status: string;
  payout: number | null;
  tracking?: {
    rotator_id?: string | null;
    destination_id?: string | null;
    subid1?: string | null;
    subid2?: string | null;
    subid3?: string | null;
    click_id?: string | null;
  } | null;
  fields?: Record<string, unknown> | null;
  source_occurred_at?: string | null;
  accepted_at?: string | null;
  sold_at?: string | null;
  created_at: string;
}): PerformanceLead {
  const tracking = lead.tracking ?? {};
  const rawUrl = lead.fields?.lp_url;
  return {
    campaign_id: lead.campaign_id,
    affiliate_id: lead.affiliate_id,
    rotator_id: tracking.rotator_id ?? null,
    destination_id: tracking.destination_id ?? null,
    subid1: tracking.subid1 ?? null,
    subid2: tracking.subid2 ?? null,
    subid3: tracking.subid3 ?? null,
    click_id: tracking.click_id ?? null,
    lp_url: typeof rawUrl === 'string' ? rawUrl : null,
    status: lead.status,
    payout: lead.payout == null || Number.isNaN(Number(lead.payout)) ? null : Number(lead.payout),
    occurred_at: lead.source_occurred_at ?? lead.accepted_at ?? lead.sold_at ?? lead.created_at,
  };
}

const NAME_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function loadPerformanceNames(clicks: PerformanceClick[], leads: PerformanceLead[]): Promise<PerformanceNames> {
  const names: PerformanceNames = {
    campaigns: new Map(),
    affiliates: new Map(),
    rotators: new Map(),
    destinations: new Map(),
  };
  const store = getRotatorMemoryStore();
  for (const rotator of store.rotators.values()) names.rotators.set(rotator.id, entityLabel(rotator.name, rotator.short_code));
  for (const destination of store.destinations.values()) names.destinations.set(destination.id, entityLabel(destination.label, destination.short_code));
  if (!hasServiceRoleConfigured()) return names;

  const ids = (values: Array<string | null>) =>
    [...new Set(values.filter((id): id is string => !!id && NAME_UUID.test(id)))];
  const campaignIds = ids([...clicks.map((row) => row.campaign_id), ...leads.map((row) => row.campaign_id)]);
  const affiliateIds = ids([...clicks.map((row) => row.affiliate_id), ...leads.map((row) => row.affiliate_id)]);
  const rotatorIds = ids([...clicks.map((row) => row.rotator_id), ...leads.map((row) => row.rotator_id)]);
  const destinationIds = ids([...clicks.map((row) => row.destination_id), ...leads.map((row) => row.destination_id)]);
  try {
    const supabase = createServiceClient();
    const [campaigns, affiliates, rotators, destinations] = await Promise.all([
      lookupNames(supabase, 'campaigns', 'name', campaignIds),
      lookupNames(supabase, 'affiliate_companies', 'name', affiliateIds),
      lookupNames(supabase, 'rotators', 'name', rotatorIds),
      lookupNames(supabase, 'rotator_destinations', 'label', destinationIds),
    ]);
    for (const [id, name] of campaigns) names.campaigns.set(id, name);
    for (const [id, name] of affiliates) names.affiliates.set(id, name);
    for (const [id, name] of rotators) names.rotators.set(id, name);
    for (const [id, name] of destinations) names.destinations.set(id, name);
    return names;
  } catch {
    return names;
  }
}

async function lookupNames(
  supabase: ReturnType<typeof createServiceClient>,
  table: 'campaigns' | 'affiliate_companies' | 'rotators' | 'rotator_destinations',
  labelColumn: 'name' | 'label',
  ids: string[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  for (let index = 0; index < ids.length; index += 100) {
    const slice = ids.slice(index, index + 100);
    const { data, error } = await supabase.from(table).select(`id, ${labelColumn}, short_code`).in('id', slice).is('deleted_at', null);
    if (error || !data) continue;
    for (const row of data as Array<Record<string, unknown>>) {
      names.set(String(row.id), entityLabel(String(row[labelColumn] ?? ''), row.short_code == null ? null : String(row.short_code)));
    }
  }
  return names;
}

export async function getWhatsAppAnalyticsReport(options?: {
  period?: string | null;
  timezone?: string;
}): Promise<ServiceResult<WhatsAppReportSummary>> {
  const portal = getAffiliatePortalStore();
  const timezone = resolveReportingTimezone(
    options?.timezone ?? portal.timezone,
  );
  const period = resolvePeriod(options?.period);
  const bounds = periodBounds(period, timezone);
  const scope = await resolvePartnerScope();
  const sources = await whatsappForReport(bounds, scope.mode === 'assigned' ? scope.affiliateIds : undefined);
  return {
    ok: true,
    value: buildWhatsAppReport({
      queue: retainAffiliateRows(scope, sources.queue, (item) => item.affiliate_id),
      logs: retainAffiliateRows(scope, sources.logs, (log) => log.affiliate_id),
      period_start: bounds.start,
      period_end: bounds.end,
    }),
  };
}

export async function getFinanceAnalyticsReport(options?: {
  period?: string | null;
  timezone?: string;
}): Promise<ServiceResult<FinanceReportSummary>> {
  const scope = await resolvePartnerScope();
  const store = getFinanceRuntimeStore();
  const portal = getAffiliatePortalStore();
  const timezone = resolveReportingTimezone(
    options?.timezone ?? store.timezone ?? portal.timezone,
  );
  const period = resolvePeriod(options?.period);
  const bounds = periodBounds(period, timezone);
  const invoices = await invoicesForReport(scope.mode === 'assigned' ? scope.affiliateIds : undefined);
  return {
    ok: true,
    value: buildFinanceReport({
      invoices: retainAffiliateRows(scope, invoices, (invoice) => invoice.affiliate_id),
      timezone,
      currency: store.currency || portal.currency,
      period_start: bounds.start,
      period_end: bounds.end,
    }),
  };
}

async function invoicesForReport(affiliateIds?: string[]) {
  const memory = getFinanceRuntimeStore().listInvoices();
  if (!hasServiceRoleConfigured()) return memory;
  const fromDb = await dbListInvoices(affiliateIds ? { affiliate_ids: affiliateIds } : undefined);
  return fromDb ?? memory;
}

async function whatsappForReport(
  bounds: { start: string | null; end: string | null },
  affiliateIds?: string[],
) {
  const store = getWhatsAppRuntimeStore();
  if (!hasServiceRoleConfigured()) return { queue: [...store.queue.values()], logs: store.logs };
  const fromDb = await dbWhatsAppReportSources({
    start: bounds.start,
    end: bounds.end,
    affiliateIds,
  });
  return fromDb ?? { queue: [...store.queue.values()], logs: store.logs };
}

export async function exportReportCsv(input: {
  report_type: string;
  role: AppRole;
  affiliate_id: string | null;
  granted?: readonly Permission[];
  period?: string | null;
  timezone?: string;
  request_affiliate_id?: string | null;
}): Promise<ServiceResult<{ csv: string; filename: string }>> {
  if (!isExportReportType(input.report_type)) {
    return { ok: false, error: 'Unsupported report_type.', status: 400 };
  }
  const reportType = input.report_type as ExportReportType;

  const permission =
    input.role === 'affiliate'
      ? ('affiliate.dashboard.read' as const)
      : ('reports.export' as const);

  const access = assertExportAccess(
    {
      role: input.role,
      affiliate_id: input.affiliate_id,
      permission,
      granted: input.granted,
    },
    reportType,
    input.request_affiliate_id,
  );
  if (!access.ok) {
    return { ok: false, error: access.error, status: 403 };
  }

  const generated_at = new Date().toISOString();
  const portal = getAffiliatePortalStore();
  const timezone = resolveReportingTimezone(
    input.timezone ?? portal.timezone,
  );
  const period = resolvePeriod(input.period);

  if (reportType === 'admin_dashboard') {
    const dash = await getAdminDashboardSummary({ period, timezone });
    if (!dash.ok) return dash;
    const csv = buildCsv({
      columns: DASHBOARD_EXPORT_COLUMNS,
      rows: flattenDashboardTotals(dash.value),
      metadata: {
        timezone: dash.value.timezone,
        currency: dash.value.currency,
        period_start: dash.value.period_start,
        period_end: dash.value.period_end,
        generated_at,
        report_type: reportType,
      },
    });
    if (!csv.ok) return { ok: false, error: csv.error, status: 400 };
    return {
      ok: true,
      value: {
        csv: csv.csv,
        filename: `affluxa-admin-dashboard-${period}.csv`,
      },
    };
  }

  if (reportType === 'affiliate_aggregates') {
    // Prefer explicit request affiliate for admins; affiliates always use session id.
    const affiliateId =
      input.role === 'affiliate'
        ? input.affiliate_id
        : input.request_affiliate_id ?? input.affiliate_id;
    if (!affiliateId) {
      return { ok: false, error: 'affiliate_id required.', status: 400 };
    }
    const report = await getAffiliateReport({
      affiliate_id: affiliateId,
      period,
      timezone,
    });
    if (!report.ok) return report;
    const csv = buildCsv({
      columns: DASHBOARD_EXPORT_COLUMNS,
      rows: [
        {
          period: report.value.period,
          timezone: report.value.timezone,
          currency: report.value.currency,
          sent: report.value.sent,
          accepted: report.value.accepted,
          sold: report.value.sold,
          filtered: report.value.filtered,
          payout: report.value.payout,
          sell_rate: report.value.sell_rate,
        },
      ],
      metadata: {
        timezone: report.value.timezone,
        currency: report.value.currency,
        period_start: report.value.period_start,
        period_end: report.value.period_end,
        generated_at,
        report_type: reportType,
      },
    });
    if (!csv.ok) return { ok: false, error: csv.error, status: 400 };
    return {
      ok: true,
      value: {
        csv: csv.csv,
        filename: `affluxa-affiliate-${affiliateId.slice(0, 8)}-${period}.csv`,
      },
    };
  }

  if (reportType === 'whatsapp') {
    const report = await getWhatsAppAnalyticsReport({ period, timezone });
    if (!report.ok) return report;
    const csv = buildCsv({
      columns: [
        { key: 'queued', header: 'queued' },
        { key: 'accepted', header: 'accepted' },
        { key: 'delivered', header: 'delivered' },
        { key: 'failed', header: 'failed' },
        { key: 'dead_letter', header: 'dead_letter' },
      ],
      rows: [report.value as unknown as Record<string, unknown>],
      metadata: {
        timezone,
        currency: portal.currency,
        period_start: null,
        period_end: null,
        generated_at,
        report_type: reportType,
      },
    });
    if (!csv.ok) return { ok: false, error: csv.error, status: 400 };
    return {
      ok: true,
      value: { csv: csv.csv, filename: 'affluxa-whatsapp-report.csv' },
    };
  }

  if (reportType === 'finance') {
    const report = await getFinanceAnalyticsReport({ period, timezone });
    if (!report.ok) return report;
    const csv = buildCsv({
      columns: [
        { key: 'invoice_count', header: 'invoice_count' },
        { key: 'invoice_amount_sum', header: 'invoice_amount_sum' },
        { key: 'paid_count', header: 'paid_count' },
        { key: 'paid_amount', header: 'paid_amount' },
        { key: 'currency', header: 'currency' },
      ],
      rows: [report.value as unknown as Record<string, unknown>],
      metadata: {
        timezone: report.value.timezone,
        currency: report.value.currency,
        period_start: null,
        period_end: null,
        generated_at,
        report_type: reportType,
      },
    });
    if (!csv.ok) return { ok: false, error: csv.error, status: 400 };
    return {
      ok: true,
      value: { csv: csv.csv, filename: 'affluxa-finance-report.csv' },
    };
  }

  if (reportType === 'rotator_tracking') {
    const report = await getTrackingAnalyticsReport({ timezone, period });
    if (!report.ok) return report;
    const csv = buildCsv({
      columns: [
        { key: 'success', header: 'postback_success' },
        { key: 'failed', header: 'postback_failed' },
        { key: 'success_rate', header: 'postback_success_rate' },
        { key: 'rotator_clicks', header: 'rotator_clicks' },
        { key: 'rotator_accepted', header: 'rotator_accepted' },
      ],
      rows: [
        {
          success: report.value.postbacks.success,
          failed: report.value.postbacks.failed,
          success_rate: report.value.postbacks.success_rate,
          rotator_clicks: report.value.rotator?.total_clicks ?? 0,
          rotator_accepted: report.value.rotator?.total_accepted ?? 0,
        },
      ],
      metadata: {
        timezone,
        currency: portal.currency,
        period_start: report.value.period_start,
        period_end: report.value.period_end,
        generated_at,
        report_type: reportType,
      },
    });
    if (!csv.ok) return { ok: false, error: csv.error, status: 400 };
    return {
      ok: true,
      value: { csv: csv.csv, filename: 'affluxa-tracking-report.csv' },
    };
  }

  return {
    ok: false,
    error: 'Export for this report_type is not implemented.',
    status: 400,
  };
}
