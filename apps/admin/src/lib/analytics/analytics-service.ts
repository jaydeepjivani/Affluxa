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
import { affiliateIsHidden, resolvePartnerScope, retainAffiliateRows, type PartnerScope } from '@/lib/affiliates/partner-scope';
import { resolveCampaignHostScope, type CampaignHostScope } from '@/lib/campaigns/campaign-host-scope';
import { listRuntimeLeads, getPostbackLogs } from '@/lib/leads/lead-runtime-store';
import { dbCountPostbackOutcomes } from '@/lib/postbacks/supabase-postback-repository';
import { zonedInputToUtcMs } from '@/lib/activity/activity-log';
import {
  affiliateIdsForCompany,
  aggregatePerformance,
  aggregatePerformanceByDate,
  alignPerformanceRows,
  companyFilterOptions,
  emptyMetrics,
  emptyMonthPerformance,
  databaseEntityIds,
  entityLabel,
  entityLookupKeys,
  indexEntities,
  isPerformanceBreakdown,
  performanceRowsOnHost,
  isSubidField,
  resolveEntityId,
  rotatorFilterOptions,
  stripLandingUrl,
  rowMatchesPerformanceSelection,
  withAffiliateCompanies,
  type PerformanceBreakdown,
  type PerformanceClick,
  type PerformanceFilterOptions,
  type PerformanceGroup,
  type PerformanceMonth,
  type LandingLookup,
  type PerformanceIndexes,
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
  filters: PerformanceFilterOptions;
  /** Current calendar month, one row per day. Independent of the period pills and from/to. */
  month: PerformanceMonth;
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
  campaignId?: string | null;
  affiliateId?: string | null;
  destinationId?: string | null;
  /** Manager company name. Applied only when `includeCompanies` is set. */
  company?: string | null;
  /** Admin and super admin. Loads manager company names and honors `company`. */
  includeCompanies?: boolean;
  /** Instant used to choose the current month. Defaults to now. */
  now?: string | null;
}): Promise<ServiceResult<PerformanceReport>> {
  const scope = await resolvePartnerScope();
  const portal = getAffiliatePortalStore();
  const timezone = resolveReportingTimezone(options?.timezone ?? portal.timezone);
  const period = resolvePeriod(options?.period);
  const custom = customBounds(options?.from, options?.to, timezone);
  const bounds = custom ?? periodBounds(period, timezone);
  const nowDate = options?.now ? new Date(options.now) : new Date();
  const now = Number.isNaN(nowDate.getTime()) ? new Date() : nowDate;
  const monthBounds = periodBounds('monthly', timezone, now);
  const host = await resolveCampaignHostScope();
  const includeCompanies = options?.includeCompanies === true;
  const catalog = await loadPerformanceCatalog(scope, host, includeCompanies);
  const hostCampaignIds = host.mode === 'all' ? null : catalog.indexes.campaigns.ids;
  const breakdown = isPerformanceBreakdown(options?.breakdown) ? options.breakdown : 'campaign';
  const subidField: SubidField = isSubidField(options?.subid) ? options.subid : 'subid2';
  const assignedIds = scope.mode === 'assigned' ? scope.affiliateIds : undefined;
  const companyIds = includeCompanies ? affiliateIdsForCompany(options?.company, catalog.affiliateCompanies) : null;
  const idScope = scopeAffiliateIds(assignedIds, companyIds, catalog.indexes.affiliates);
  const filters = {
    ...catalog.options,
    companies: includeCompanies ? catalog.options.companies : [],
    affiliates: companyIds ? catalog.options.affiliates.filter((row) => companyIds.has(row.id)) : catalog.options.affiliates,
  };
  const blank = {
    timezone,
    currency: portal.currency || 'USD',
    breakdown,
    period_start: bounds.start,
    period_end: bounds.end,
    range: custom ? ('custom' as const) : ('period' as const),
    totals: emptyMetrics(),
    groups: [] as PerformanceGroup[],
    truncated: false,
    filters,
    month: emptyMonthPerformance(now, timezone),
  };
  if (idScope && idScope.length === 0) return { ok: true, value: blank };
  const lookupIds = idScope ? entityLookupKeys(idScope, catalog.indexes.affiliates) : undefined;
  const sameWindow = bounds.start === monthBounds.start && bounds.end === monthBounds.end;
  const [loadedClicks, loadedLeads, loadedMonthClicks, loadedMonthLeads] = await Promise.all([
    loadPerformanceClicks(bounds, lookupIds),
    loadPerformanceLeads(bounds, lookupIds),
    sameWindow ? Promise.resolve(null) : loadPerformanceClicks(monthBounds, lookupIds),
    sameWindow ? Promise.resolve(null) : loadPerformanceLeads(monthBounds, lookupIds),
  ]);
  const aligned = alignPerformanceRows(loadedClicks.rows, loadedLeads.rows, catalog.indexes);
  const allowed = idScope
    ? new Set(idScope.map((id) => resolveEntityId(id, catalog.indexes.affiliates) ?? id))
    : null;
  const selection = {
    campaignId: resolveEntityId(options?.campaignId, catalog.indexes.campaigns),
    affiliateId: resolveEntityId(options?.affiliateId, catalog.indexes.affiliates),
    destinationId: resolveEntityId(options?.destinationId, catalog.indexes.destinations),
    allowedAffiliateIds: allowed,
  };
  const clicks = performanceRowsOnHost(
    aligned.clicks.filter((row) => rowMatchesPerformanceSelection(row, selection)),
    hostCampaignIds,
  );
  const leads = performanceRowsOnHost(
    aligned.leads.filter((row) => rowMatchesPerformanceSelection(row, selection)),
    hostCampaignIds,
  );
  const aggregated = aggregatePerformance({
    breakdown,
    clicks,
    leads,
    names: catalog.names,
    landing: catalog.landing,
    subidField,
  });
  const monthSourceClicks = loadedMonthClicks ?? loadedClicks;
  const monthSourceLeads = loadedMonthLeads ?? loadedLeads;
  const monthAligned = sameWindow ? aligned : alignPerformanceRows(monthSourceClicks.rows, monthSourceLeads.rows, catalog.indexes);
  const month = aggregatePerformanceByDate({
    clicks: performanceRowsOnHost(
      monthAligned.clicks.filter((row) => rowMatchesPerformanceSelection(row, selection)),
      hostCampaignIds,
    ),
    leads: performanceRowsOnHost(
      monthAligned.leads.filter((row) => rowMatchesPerformanceSelection(row, selection)),
      hostCampaignIds,
    ),
    now,
    timeZone: timezone,
    truncated: monthSourceClicks.truncated || monthSourceLeads.truncated,
  });
  return {
    ok: true,
    value: {
      ...blank,
      totals: aggregated.totals,
      groups:
        includeCompanies && breakdown === 'affiliate'
          ? withAffiliateCompanies(aggregated.groups, catalog.affiliateCompanies)
          : aggregated.groups,
      truncated: loadedClicks.truncated || loadedLeads.truncated,
      month,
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
  const databaseIds = affiliateIds ? databaseEntityIds(affiliateIds) : undefined;
  if (affiliateIds?.length && !databaseIds?.length) return { rows: memory, truncated: false };
  try {
    const supabase = createServiceClient();
    let query = supabase
      .from('rotator_clicks')
      .select('click_id, campaign_id, affiliate_id, rotator_id, destination_id, landing_page_id, redirect_url, subid1, subid2, subid3, created_at')
      .limit(PERFORMANCE_ROW_LIMIT);
    if (databaseIds?.length) query = query.in('affiliate_id', databaseIds);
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
        landing_page_id: row.landing_page_id == null ? null : String(row.landing_page_id),
        redirect_url: row.redirect_url == null ? null : String(row.redirect_url),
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
  landing_page_id?: string | null;
  redirect_url?: string | null;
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
    landing_page_id: click.landing_page_id ?? null,
    redirect_url: click.redirect_url ?? null,
    subid1: click.subid1 ?? null,
    subid2: click.subid2 ?? null,
    subid3: click.subid3 ?? null,
    created_at: click.created_at,
  };
}

const PERFORMANCE_LEAD_COLUMNS =
  'id, integration_id, external_lead_id, campaign_id, affiliate_id, status, payout, filter_reason, tracking, fields, source_occurred_at, accepted_at, sold_at, created_at';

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
  const databaseIds = affiliateIds ? databaseEntityIds(affiliateIds) : undefined;
  if (affiliateIds?.length && !databaseIds?.length) return { rows: memory.map((lead) => lead.row), truncated: false };
  try {
    const supabase = createServiceClient();
    let query = supabase.from('leads').select(PERFORMANCE_LEAD_COLUMNS).is('deleted_at', null).limit(PERFORMANCE_ROW_LIMIT);
    if (databaseIds?.length) query = query.in('affiliate_id', databaseIds);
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

function toPerformanceLead(lead: {
  campaign_id: string | null;
  affiliate_id: string | null;
  status: string;
  payout: number | null;
  filter_reason?: string | null;
  tracking?: {
    rotator_id?: string | null;
    destination_id?: string | null;
    landing_page_id?: string | null;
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
    landing_page_id: tracking.landing_page_id ?? null,
    subid1: tracking.subid1 ?? null,
    subid2: tracking.subid2 ?? null,
    subid3: tracking.subid3 ?? null,
    click_id: tracking.click_id ?? null,
    lp_url: typeof rawUrl === 'string' ? rawUrl : null,
    status: lead.status,
    payout: lead.payout == null || Number.isNaN(Number(lead.payout)) ? null : Number(lead.payout),
    filter_reason: lead.filter_reason == null || !String(lead.filter_reason).trim() ? null : String(lead.filter_reason).trim(),
    occurred_at: lead.source_occurred_at ?? lead.accepted_at ?? lead.sold_at ?? lead.created_at,
  };
}

type CatalogEntity = {
  id: string;
  name: string;
  code: string | null;
  parentId: string | null;
  landingPageId: string | null;
  url: string | null;
  deleted: boolean;
};

type PerformanceCatalog = {
  names: PerformanceNames;
  indexes: PerformanceIndexes;
  options: PerformanceFilterOptions;
  landing: LandingLookup;
  /** Affiliate id to manager company name. Empty unless the viewer is an admin. */
  affiliateCompanies: Map<string, string>;
};

function scopeAffiliateIds(
  assignedIds: string[] | undefined,
  companyIds: ReadonlySet<string> | null,
  affiliates: PerformanceIndexes['affiliates'],
): string[] | undefined {
  if (!companyIds) return assignedIds;
  const source = assignedIds ?? [...companyIds];
  return source.filter((id) => {
    const resolved = resolveEntityId(id, affiliates) ?? id;
    return companyIds.has(resolved) || companyIds.has(id);
  });
}

function labeled(rows: readonly CatalogEntity[]): Array<{ id: string; label: string }> {
  return rows
    .map((row) => ({ id: row.id, label: entityLabel(row.name, row.code) || row.id }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function catalogFrom(entities: {
  campaigns: CatalogEntity[];
  affiliates: CatalogEntity[];
  rotators: CatalogEntity[];
  destinations: CatalogEntity[];
  /** Includes soft-deleted pages so older clicks still resolve a URL. */
  landingPages: CatalogEntity[];
  /** Includes soft-deleted destinations so a click can still find its page. */
  destinationLinks: CatalogEntity[];
}): PerformanceCatalog {
  const names: PerformanceNames = {
    campaigns: new Map(entities.campaigns.map((row) => [row.id, entityLabel(row.name, row.code)])),
    affiliates: new Map(entities.affiliates.map((row) => [row.id, entityLabel(row.name, row.code)])),
    rotators: new Map(entities.rotators.map((row) => [row.id, entityLabel(row.name, row.code)])),
    destinations: new Map(entities.destinations.map((row) => [row.id, entityLabel(row.name, row.code)])),
  };
  const indexes: PerformanceIndexes = {
    campaigns: indexEntities(entities.campaigns),
    affiliates: indexEntities(entities.affiliates),
    rotators: indexEntities(entities.rotators),
    destinations: indexEntities(entities.destinations),
    landingPages: indexEntities(entities.landingPages),
  };
  const landing = landingLookup(entities.landingPages, entities.destinationLinks);
  return {
    names,
    indexes,
    options: {
      campaigns: labeled(entities.campaigns),
      affiliates: labeled(entities.affiliates),
      companies: [],
      rotators: rotatorFilterOptions(
        labeled(entities.rotators),
        entities.destinations.map((row) => ({
          id: row.id,
          label: entityLabel(row.name, row.code) || row.id,
          rotatorId: row.parentId,
        })),
      ),
    },
    landing,
    affiliateCompanies: new Map(),
  };
}

function landingLookup(pages: readonly CatalogEntity[], destinations: readonly CatalogEntity[]): LandingLookup {
  const pageUrls = new Map<string, string>();
  const urlPages = new Map<string, string>();
  const remember = (pageId: string, rawUrl: string | null) => {
    const url = rawUrl ? stripLandingUrl(rawUrl) : '';
    if (!pageId || !url) return;
    if (!pageUrls.has(pageId)) pageUrls.set(pageId, url);
    if (!urlPages.has(url)) urlPages.set(url, pageId);
  };
  for (const page of pages) remember(page.id, page.url);
  const destinationPages = new Map<string, string>();
  for (const destination of destinations) {
    if (!destination.landingPageId) continue;
    destinationPages.set(destination.id, destination.landingPageId);
    remember(destination.landingPageId, destination.url);
  }
  return { destinationPages, pageUrls, urlPages };
}

function memoryCatalogEntities(): {
  campaigns: CatalogEntity[];
  affiliates: CatalogEntity[];
  rotators: CatalogEntity[];
  destinations: CatalogEntity[];
  landingPages: CatalogEntity[];
  destinationLinks: CatalogEntity[];
} {
  const store = getRotatorMemoryStore();
  const destinations = [...store.destinations.values()].map((destination) => ({
    id: destination.id,
    name: destination.label,
    code: destination.short_code ?? null,
    parentId: destination.rotator_id,
    landingPageId: destination.landing_page_id,
    url: destination.destination_url,
    deleted: false,
  }));
  return {
    campaigns: [],
    affiliates: [],
    rotators: [...store.rotators.values()].map((rotator) => ({
      id: rotator.id,
      name: rotator.name,
      code: rotator.short_code ?? null,
      parentId: null,
      landingPageId: null,
      url: null,
      deleted: false,
    })),
    destinations,
    landingPages: [],
    destinationLinks: destinations,
  };
}

async function fetchCatalogTable(
  supabase: ReturnType<typeof createServiceClient>,
  table: 'campaigns' | 'affiliate_companies' | 'rotators' | 'rotator_destinations' | 'landing_pages',
  labelColumn: 'name' | 'label',
  parentColumn?: 'rotator_id',
  ids?: string[],
  extras?: { includeDeleted?: boolean; landingPage?: boolean; url?: boolean; hostname?: string },
): Promise<CatalogEntity[]> {
  if (ids && ids.length === 0) return [];
  if (ids && ids.length > 500) {
    const rows: CatalogEntity[] = [];
    for (let index = 0; index < ids.length; index += 500) {
      rows.push(...(await fetchCatalogTable(supabase, table, labelColumn, parentColumn, ids.slice(index, index + 500), extras)));
    }
    return rows;
  }
  const columns = ['id', labelColumn, 'short_code', 'deleted_at', parentColumn, extras?.landingPage ? 'landing_page_id' : '', extras?.url ? 'destination_url' : '']
    .filter(Boolean)
    .join(', ');
  const rows: CatalogEntity[] = [];
  for (let from = 0; from < 5000; from += 1000) {
    let query = supabase.from(table).select(columns).range(from, from + 999);
    if (!extras?.includeDeleted) query = query.is('deleted_at', null);
    if (extras?.hostname) query = query.eq('hostname', extras.hostname);
    if (ids) query = query.in('id', ids.slice(0, 500));
    const { data, error } = await query;
    if (error || !data?.length) break;
    for (const row of data as unknown as Array<Record<string, unknown>>) {
      rows.push({
        id: String(row.id),
        name: String(row[labelColumn] ?? ''),
        code: row.short_code == null ? null : String(row.short_code),
        parentId: parentColumn && row[parentColumn] != null ? String(row[parentColumn]) : null,
        landingPageId: row.landing_page_id == null ? null : String(row.landing_page_id),
        url: row.destination_url == null ? null : String(row.destination_url),
        deleted: row.deleted_at != null,
      });
    }
    if (data.length < 1000) break;
  }
  return rows;
}

async function loadPerformanceCatalog(scope: PartnerScope, host: CampaignHostScope, includeCompanies: boolean): Promise<PerformanceCatalog> {
  const memory = memoryCatalogEntities();
  if (!hasServiceRoleConfigured()) return catalogFrom(memory);
  try {
    const supabase = createServiceClient();
    const affiliateIds = scope.mode === 'assigned' ? scope.affiliateIds : undefined;
    const [campaigns, affiliates, rotators, destinationLinks, landingPages] = await Promise.all([
      host.mode === 'none'
        ? Promise.resolve([])
        : fetchCatalogTable(supabase, 'campaigns', 'name', undefined, undefined, host.mode === 'host' ? { hostname: host.hostname } : undefined),
      fetchCatalogTable(supabase, 'affiliate_companies', 'name', undefined, affiliateIds),
      fetchCatalogTable(supabase, 'rotators', 'name'),
      fetchCatalogTable(supabase, 'rotator_destinations', 'label', 'rotator_id', undefined, {
        includeDeleted: true,
        landingPage: true,
        url: true,
      }),
      fetchCatalogTable(supabase, 'landing_pages', 'label', undefined, undefined, { includeDeleted: true, url: true }),
    ]);
    const merge = (base: CatalogEntity[], extra: CatalogEntity[]) => {
      const byId = new Map(base.map((row) => [row.id, row]));
      for (const row of extra) byId.set(row.id, row);
      return [...byId.values()];
    };
    const links = merge(memory.destinationLinks, destinationLinks);
    const mergedAffiliates = merge(memory.affiliates, affiliates);
    const catalog = catalogFrom({
      campaigns: merge(memory.campaigns, campaigns),
      affiliates: mergedAffiliates,
      rotators: merge(memory.rotators, rotators),
      destinations: links.filter((row) => !row.deleted),
      landingPages: merge(memory.landingPages, landingPages),
      destinationLinks: links,
    });
    if (!includeCompanies) return catalog;
    catalog.affiliateCompanies = await loadAffiliateCompanyNames(supabase, mergedAffiliates.map((row) => row.id));
    catalog.options = { ...catalog.options, companies: companyFilterOptions(catalog.affiliateCompanies) };
    return catalog;
  } catch {
    return catalogFrom(memory);
  }
}

/** Affiliate id to the manager's company name. Empty when the lookup fails. */
async function loadAffiliateCompanyNames(
  supabase: ReturnType<typeof createServiceClient>,
  affiliateIds: string[],
): Promise<Map<string, string>> {
  const companies = new Map<string, string>();
  const unique = [...new Set(affiliateIds.filter(Boolean))];
  if (unique.length === 0) return companies;
  const managerByAffiliate = new Map<string, string>();
  for (let index = 0; index < unique.length; index += 500) {
    const { data, error } = await supabase
      .from('affiliate_companies')
      .select('id, manager_id')
      .in('id', unique.slice(index, index + 500))
      .is('deleted_at', null);
    if (error || !data) {
      console.error('loadAffiliateCompanyNames', error?.code, error?.message);
      return new Map();
    }
    for (const row of data) {
      if (row.manager_id) managerByAffiliate.set(String(row.id), String(row.manager_id));
    }
  }
  const managerIds = [...new Set(managerByAffiliate.values())];
  const names = new Map<string, string>();
  for (let index = 0; index < managerIds.length; index += 500) {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, company_name')
      .in('id', managerIds.slice(index, index + 500));
    if (error || !data) {
      console.error('loadAffiliateCompanyNames', error?.code, error?.message);
      return new Map();
    }
    for (const row of data) {
      const name = String(row.company_name ?? '').trim();
      if (name) names.set(String(row.id), name);
    }
  }
  for (const [affiliateId, managerId] of managerByAffiliate) {
    const name = names.get(managerId);
    if (name) companies.set(affiliateId, name);
  }
  return companies;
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
