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
import { getFinanceRuntimeStore } from '@/lib/finance/runtime-store';
import { getWhatsAppRuntimeStore } from '@/lib/whatsapp/runtime-store';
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
  const financeStore = getFinanceRuntimeStore();
  const waStore = getWhatsAppRuntimeStore();
  const whatsapp = buildWhatsAppReport({
    queue: retainAffiliateRows(scope, [...waStore.queue.values()], (item) => item.affiliate_id),
    logs: retainAffiliateRows(scope, waStore.logs, (log) => log.affiliate_id),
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
    invoices: retainAffiliateRows(scope, financeStore.listInvoices(), (invoice) => invoice.affiliate_id),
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
  return { ok: true, value: report };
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
  const store = getWhatsAppRuntimeStore();
  return {
    ok: true,
    value: buildWhatsAppReport({
      queue: retainAffiliateRows(scope, [...store.queue.values()], (item) => item.affiliate_id),
      logs: retainAffiliateRows(scope, store.logs, (log) => log.affiliate_id),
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
  return {
    ok: true,
    value: buildFinanceReport({
      invoices: retainAffiliateRows(scope, store.listInvoices(), (invoice) => invoice.affiliate_id),
      timezone,
      currency: store.currency || portal.currency,
      period_start: bounds.start,
      period_end: bounds.end,
    }),
  };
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
