/**
 * M08.2–M08.5 — Platform / affiliate / rotator / tracking / WhatsApp / finance aggregates.
 * Never returns lead fields, customer PII, or secrets.
 */

import {
  aggregateAffiliateMetrics,
  assertAggregateOnly,
  computeSellRate,
  periodBounds,
  type AffiliateDashboardAggregates,
  type AffiliateMetricLeadInput,
  type AffiliateMetricPeriod,
} from './affiliate-metrics';
import type { InvoiceRecord } from './finance';
import type { LeadProjection } from './lead-projection';
import type { PostbackLog } from './postbacks';
import {
  analyticsReconciles,
  buildRotatorAnalytics,
  conversionRate,
  type RotatorAnalyticsSummary,
  type RotatorClickStat,
  type RotatorConversionStat,
} from './rotator-analytics';
import {
  DEFAULT_REPORTING_CURRENCY,
  DEFAULT_REPORTING_TIMEZONE,
} from './reporting-metrics';
import type {
  DeliveryStatus,
  NotificationLog,
  NotificationQueueItem,
  QueueStatus,
} from './whatsapp-queue';

export type PlatformLeadTotals = {
  sent: number;
  accepted: number;
  sold: number;
  filtered: number;
  payout: number;
  currency: string;
  sell_rate: number | null;
};

export type PlatformTrendPoint = {
  date: string; // YYYY-MM-DD in reporting timezone
  sent: number;
  accepted: number;
  sold: number;
  payout: number;
};

export type PlatformAffiliateSummary = {
  affiliate_id: string;
  sent: number;
  accepted: number;
  sold: number;
  filtered: number;
  payout: number;
};

export type PlatformCampaignSummary = {
  campaign_id: string;
  sent: number;
  accepted: number;
  sold: number;
  payout: number;
};

export type AdminDashboardSummary = {
  period: AffiliateMetricPeriod;
  timezone: string;
  period_start: string | null;
  period_end: string | null;
  currency: string;
  totals: PlatformLeadTotals;
  trends: PlatformTrendPoint[];
  by_affiliate: PlatformAffiliateSummary[];
  by_campaign: PlatformCampaignSummary[];
  rotator: {
    total_clicks: number;
    total_accepted: number;
    total_sold: number;
    fallback_clicks: number;
    conversion_rate: number | null;
  };
  finance: {
    invoice_count: number;
    invoice_amount_sum: number;
    paid_count: number;
    paid_amount: number;
  };
  whatsapp: WhatsAppReportSummary;
  reconciles: boolean;
};

export type TrackingReportSummary = {
  timezone: string;
  period_start: string | null;
  period_end: string | null;
  postbacks: {
    success: number;
    failed: number;
    skipped: number;
    duplicate: number;
    success_rate: number | null;
  };
  rotator: RotatorAnalyticsSummary | null;
  reconciles: boolean;
};

export type WhatsAppReportSummary = {
  queued: number;
  processing: number;
  accepted: number;
  sent: number;
  delivered: number;
  failed: number;
  dead_letter: number;
  log_attempts: number;
  reconciles: boolean;
};

export type FinanceReportSummary = {
  timezone: string;
  currency: string;
  invoice_count: number;
  invoice_amount_sum: number;
  by_status: Record<string, number>;
  paid_count: number;
  paid_amount: number;
  pending_payment_count: number;
  reconciles: boolean;
};

function leadEventTs(lead: AffiliateMetricLeadInput): string {
  return (
    lead.source_occurred_at ??
    lead.accepted_at ??
    lead.sold_at ??
    lead.created_at
  );
}

function inBounds(
  iso: string,
  start: string | null,
  end: string | null,
): boolean {
  if (!start && !end) return true;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return false;
  if (start && ts < Date.parse(start)) return false;
  if (end && ts >= Date.parse(end)) return false;
  return true;
}

function calendarDateInZone(iso: string, timezone: string): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${day}`;
}

function emptyTotals(currency: string): PlatformLeadTotals {
  return {
    sent: 0,
    accepted: 0,
    sold: 0,
    filtered: 0,
    payout: 0,
    currency,
    sell_rate: null,
  };
}

function bumpLeadTotals(
  totals: PlatformLeadTotals,
  lead: AffiliateMetricLeadInput,
): void {
  const amount = typeof lead.payout === 'number' ? lead.payout : 0;
  if (lead.currency) totals.currency = lead.currency;
  totals.sent += 1;
  if (lead.status === 'accepted' || lead.status === 'sold') totals.accepted += 1;
  if (lead.status === 'sold') {
    totals.sold += 1;
    totals.payout += amount;
  }
  if (lead.status === 'filtered' || lead.status === 'rejected') {
    totals.filtered += 1;
  }
  totals.sell_rate = computeSellRate(totals.sold, totals.accepted);
}

/**
 * Build admin platform dashboard from lead projections + optional side systems.
 * Affiliate breakdowns are aggregate-only (no fields/PII).
 */
export function buildAdminDashboard(input: {
  period: AffiliateMetricPeriod;
  timezone?: string;
  currency?: string;
  leads: AffiliateMetricLeadInput[];
  now?: Date;
  rotator?: {
    total_clicks: number;
    total_accepted: number;
    total_sold: number;
    fallback_clicks: number;
  };
  invoices?: InvoiceRecord[];
  whatsapp?: WhatsAppReportSummary;
}): AdminDashboardSummary {
  const timezone = input.timezone ?? DEFAULT_REPORTING_TIMEZONE;
  const currency = input.currency ?? DEFAULT_REPORTING_CURRENCY;
  const bounds = periodBounds(input.period, timezone, input.now);
  const scoped = input.leads.filter((lead) =>
    inBounds(leadEventTs(lead), bounds.start, bounds.end),
  );

  const totals = emptyTotals(currency);
  const byAffiliate = new Map<string, PlatformAffiliateSummary>();
  const byCampaign = new Map<string, PlatformCampaignSummary>();
  const trends = new Map<string, PlatformTrendPoint>();

  for (const lead of scoped) {
    bumpLeadTotals(totals, lead);
    const amount = typeof lead.payout === 'number' ? lead.payout : 0;

    const affId = lead.affiliate_id ?? 'unknown';
    let aff = byAffiliate.get(affId);
    if (!aff) {
      aff = {
        affiliate_id: affId,
        sent: 0,
        accepted: 0,
        sold: 0,
        filtered: 0,
        payout: 0,
      };
      byAffiliate.set(affId, aff);
    }
    aff.sent += 1;
    if (lead.status === 'accepted' || lead.status === 'sold') aff.accepted += 1;
    if (lead.status === 'sold') {
      aff.sold += 1;
      aff.payout += amount;
    }
    if (lead.status === 'filtered' || lead.status === 'rejected') aff.filtered += 1;

    const campId = lead.campaign_id ?? 'unknown';
    let camp = byCampaign.get(campId);
    if (!camp) {
      camp = { campaign_id: campId, sent: 0, accepted: 0, sold: 0, payout: 0 };
      byCampaign.set(campId, camp);
    }
    camp.sent += 1;
    if (lead.status === 'accepted' || lead.status === 'sold') camp.accepted += 1;
    if (lead.status === 'sold') {
      camp.sold += 1;
      camp.payout += amount;
    }

    const date = calendarDateInZone(leadEventTs(lead), timezone);
    let point = trends.get(date);
    if (!point) {
      point = { date, sent: 0, accepted: 0, sold: 0, payout: 0 };
      trends.set(date, point);
    }
    point.sent += 1;
    if (lead.status === 'accepted' || lead.status === 'sold') point.accepted += 1;
    if (lead.status === 'sold') {
      point.sold += 1;
      point.payout += amount;
    }
  }

  const invoices = input.invoices ?? [];
  const invoice_amount_sum = invoices.reduce((s, i) => s + i.amount, 0);
  const paid = invoices.filter((i) => i.payment_status === 'paid');
  const paid_amount = paid.reduce(
    (s, i) => s + (i.approved_amount ?? i.amount),
    0,
  );

  const rotator = input.rotator ?? {
    total_clicks: 0,
    total_accepted: 0,
    total_sold: 0,
    fallback_clicks: 0,
  };

  const whatsapp =
    input.whatsapp ??
    ({
      queued: 0,
      processing: 0,
      accepted: 0,
      sent: 0,
      delivered: 0,
      failed: 0,
      dead_letter: 0,
      log_attempts: 0,
      reconciles: true,
    } satisfies WhatsAppReportSummary);

  const affiliateSum = [...byAffiliate.values()].reduce((s, a) => s + a.sent, 0);
  const campaignSum = [...byCampaign.values()].reduce((s, c) => s + c.sent, 0);
  const trendSum = [...trends.values()].reduce((s, t) => s + t.sent, 0);

  return {
    period: input.period,
    timezone,
    period_start: bounds.start,
    period_end: bounds.end,
    currency: totals.currency,
    totals,
    trends: [...trends.values()].sort((a, b) => a.date.localeCompare(b.date)),
    by_affiliate: [...byAffiliate.values()].sort((a, b) => b.sent - a.sent),
    by_campaign: [...byCampaign.values()].sort((a, b) => b.sent - a.sent),
    rotator: {
      ...rotator,
      conversion_rate: conversionRate(
        rotator.total_accepted,
        rotator.total_clicks,
      ),
    },
    finance: {
      invoice_count: invoices.length,
      invoice_amount_sum,
      paid_count: paid.length,
      paid_amount,
    },
    whatsapp,
    reconciles:
      affiliateSum === totals.sent &&
      campaignSum === totals.sent &&
      trendSum === totals.sent,
  };
}

/** Affiliate-scoped aggregate report (extends M05.2). */
export function buildAffiliateAggregateReport(input: {
  affiliate_id: string;
  period: AffiliateMetricPeriod;
  timezone?: string;
  currency?: string;
  leads: AffiliateMetricLeadInput[];
  now?: Date;
}): AffiliateDashboardAggregates & { reconciles: boolean; privacy_ok: boolean } {
  const aggregates = aggregateAffiliateMetrics({
    affiliate_id: input.affiliate_id,
    period: input.period,
    timezone: input.timezone ?? DEFAULT_REPORTING_TIMEZONE,
    currency: input.currency ?? DEFAULT_REPORTING_CURRENCY,
    leads: input.leads,
    now: input.now,
  });
  const privacy = assertAggregateOnly(
    aggregates as unknown as Record<string, unknown>,
  );
  const breakdownSent =
    aggregates.by_campaign.reduce((s, r) => s + r.sent, 0) === aggregates.sent ||
    aggregates.by_campaign.length === 0;
  return {
    ...aggregates,
    reconciles: breakdownSent,
    privacy_ok: privacy.ok,
  };
}

export function buildTrackingReport(input: {
  timezone?: string;
  period_start?: string | null;
  period_end?: string | null;
  postbackLogs: PostbackLog[];
  rotatorAnalytics?: RotatorAnalyticsSummary | null;
}): TrackingReportSummary {
  const timezone = input.timezone ?? DEFAULT_REPORTING_TIMEZONE;
  const start = input.period_start ?? null;
  const end = input.period_end ?? null;
  const logs = input.postbackLogs.filter((log) =>
    inBounds(log.created_at, start, end),
  );
  let success = 0;
  let failed = 0;
  let skipped = 0;
  let duplicate = 0;
  for (const log of logs) {
    if (log.outcome === 'success') success += 1;
    else if (log.outcome === 'failed') failed += 1;
    else if (log.outcome === 'skipped') skipped += 1;
    else if (log.outcome === 'duplicate') duplicate += 1;
  }
  const denom = success + failed;
  const rotator = input.rotatorAnalytics ?? null;
  return {
    timezone,
    period_start: start,
    period_end: end,
    postbacks: {
      success,
      failed,
      skipped,
      duplicate,
      success_rate: denom === 0 ? null : success / denom,
    },
    rotator,
    reconciles: rotator ? analyticsReconciles(rotator) : true,
  };
}

export function buildWhatsAppReport(input: {
  queue: NotificationQueueItem[];
  logs: NotificationLog[];
}): WhatsAppReportSummary {
  let queued = 0;
  let processing = 0;
  let accepted = 0;
  let sent = 0;
  let delivered = 0;
  let failed = 0;
  let dead_letter = 0;

  const countDelivery = (status: DeliveryStatus | QueueStatus) => {
    if (status === 'queued' || status === 'pending') queued += 1;
    else if (status === 'processing') processing += 1;
    else if (status === 'accepted') accepted += 1;
    else if (status === 'sent') sent += 1;
    else if (status === 'delivered' || status === 'read') delivered += 1;
    else if (status === 'failed') failed += 1;
    else if (status === 'dead_letter') dead_letter += 1;
  };

  for (const item of input.queue) {
    countDelivery(item.delivery_status);
  }

  const fromQueue =
    queued + processing + accepted + sent + delivered + failed + dead_letter;
  return {
    queued,
    processing,
    accepted,
    sent,
    delivered,
    failed,
    dead_letter,
    log_attempts: input.logs.length,
    reconciles: fromQueue === input.queue.length,
  };
}

export function buildFinanceReport(input: {
  invoices: InvoiceRecord[];
  timezone?: string;
  currency?: string;
}): FinanceReportSummary {
  const timezone = input.timezone ?? DEFAULT_REPORTING_TIMEZONE;
  const currency = input.currency ?? DEFAULT_REPORTING_CURRENCY;
  const by_status: Record<string, number> = {};
  let invoice_amount_sum = 0;
  let paid_count = 0;
  let paid_amount = 0;
  let pending_payment_count = 0;

  for (const inv of input.invoices) {
    by_status[inv.invoice_status] = (by_status[inv.invoice_status] ?? 0) + 1;
    invoice_amount_sum += inv.amount;
    if (inv.payment_status === 'paid') {
      paid_count += 1;
      paid_amount += inv.approved_amount ?? inv.amount;
    }
    if (
      inv.payment_status === 'pending' ||
      inv.payment_status === 'processing' ||
      (inv.invoice_status === 'approved' && !inv.payment_status)
    ) {
      pending_payment_count += 1;
    }
  }

  const statusSum = Object.values(by_status).reduce((s, n) => s + n, 0);
  return {
    timezone,
    currency,
    invoice_count: input.invoices.length,
    invoice_amount_sum,
    by_status,
    paid_count,
    paid_amount,
    pending_payment_count,
    reconciles: statusSum === input.invoices.length,
  };
}

/** Helper to assemble rotator analytics from raw click/conversion rows. */
export function buildRotatorReport(input: {
  rotator_id: string;
  business_date: string;
  timezone: string;
  destinations: Array<{
    id: string;
    label: string;
    is_fallback: boolean;
    weight: number;
    daily_cap: number | null;
  }>;
  clicks: RotatorClickStat[];
  conversions: RotatorConversionStat[];
}): RotatorAnalyticsSummary & { reconciles: boolean } {
  const summary = buildRotatorAnalytics(input);
  return { ...summary, reconciles: analyticsReconciles(summary) };
}

/** Strip forbidden keys from any report payload before client response. */
export function sanitizeReportPayload(
  payload: Record<string, unknown>,
): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  const check = assertAggregateOnly(payload);
  if (!check.ok) return check;
  const forbiddenNested = ['fields', 'customer', 'token', 'secret', 'password'];
  const json = JSON.stringify(payload);
  for (const key of forbiddenNested) {
    if (json.includes(`"${key}"`)) {
      return {
        ok: false,
        error: `Report payload must not include '${key}'.`,
      };
    }
  }
  return { ok: true, value: payload };
}

export type LeadLike = Pick<
  LeadProjection,
  | 'affiliate_id'
  | 'campaign_id'
  | 'status'
  | 'payout'
  | 'currency'
  | 'tracking'
  | 'source_occurred_at'
  | 'accepted_at'
  | 'sold_at'
  | 'created_at'
>;
