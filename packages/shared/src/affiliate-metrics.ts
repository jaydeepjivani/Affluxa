/** M05.2 — Affiliate dashboard aggregate metrics (never lead rows). */

import type { LeadProjection, LeadStatus } from './lead-projection';
import { stripLandingUrl } from './landing-url';

export const AFFILIATE_METRIC_PERIODS = [
  'daily',
  'weekly',
  'monthly',
  'all_time',
] as const;
export type AffiliateMetricPeriod = (typeof AFFILIATE_METRIC_PERIODS)[number];

export const AFFILIATE_SUBID_FIELDS = ['subid1', 'subid2', 'subid3'] as const;
export type AffiliateSubidField = (typeof AFFILIATE_SUBID_FIELDS)[number];

export function isAffiliateSubidField(value: string | null | undefined): value is AffiliateSubidField {
  return !!value && (AFFILIATE_SUBID_FIELDS as readonly string[]).includes(value);
}

export type AffiliateMetricBreakdown = {
  key: string;
  label: string;
  /** Rotator clicks for this affiliate in the period. */
  clicks: number;
  sent: number;
  accepted: number;
  sold: number;
  filtered: number;
  payout: number;
};

export type AffiliateDashboardAggregates = {
  affiliate_id: string;
  period: AffiliateMetricPeriod;
  timezone: string;
  period_start: string | null;
  period_end: string | null;
  /** Rotator clicks recorded for this affiliate. Another company's copy of the same email is a different affiliate and is not included. */
  clicks: number;
  sent: number;
  accepted: number;
  sold: number;
  filtered: number;
  payout: number;
  currency: string;
  sell_rate: number | null;
  by_campaign: AffiliateMetricBreakdown[];
  by_landing_page: AffiliateMetricBreakdown[];
  by_sub_source: AffiliateMetricBreakdown[];
};

export type AffiliateMetricLeadInput = Pick<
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
> & {
  /** Dynamic lead fields. Only `lp_url` is read, and it is never returned. */
  fields?: Record<string, unknown> | null;
};

const SENT_STATUSES: ReadonlySet<LeadStatus> = new Set([
  'created',
  'accepted',
  'filtered',
  'sold',
  'rejected',
  'corrected',
]);

/**
 * Sell rate = sold / accepted with zero-safe handling (null when no accepted).
 * Documented in docs/05_UI_METRICS.md and docs/baseline/AFFILIATE_PORTAL.md.
 */
export function computeSellRate(sold: number, accepted: number): number | null {
  if (accepted <= 0) return null;
  return sold / accepted;
}

export function isAffiliateMetricPeriod(
  value: unknown,
): value is AffiliateMetricPeriod {
  return (
    typeof value === 'string' &&
    (AFFILIATE_METRIC_PERIODS as readonly string[]).includes(value)
  );
}

/**
 * Compute inclusive period start/end ISO bounds in the reporting timezone.
 * Boundaries use calendar days in `timezone` (not the server local zone).
 */
export function periodBounds(
  period: AffiliateMetricPeriod,
  timezone: string,
  now: Date = new Date(),
): { start: string | null; end: string | null } {
  if (period === 'all_time') {
    return { start: null, end: null };
  }

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);

  const lookup = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? '00';

  const year = Number(lookup('year'));
  const month = Number(lookup('month'));
  const day = Number(lookup('day'));

  const zonedMidnightUtc = (y: number, m: number, d: number): Date => {
    // Approximate zone offset by formatting a UTC candidate and adjusting.
    const utcGuess = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
    const asZone = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(utcGuess);
    const zYear = Number(asZone.find((p) => p.type === 'year')?.value);
    const zMonth = Number(asZone.find((p) => p.type === 'month')?.value);
    const zDay = Number(asZone.find((p) => p.type === 'day')?.value);
    const zHour = Number(asZone.find((p) => p.type === 'hour')?.value);
    const zMinute = Number(asZone.find((p) => p.type === 'minute')?.value);
    const zSecond = Number(asZone.find((p) => p.type === 'second')?.value);
    const asUtcEquivalent = Date.UTC(zYear, zMonth - 1, zDay, zHour, zMinute, zSecond);
    const offsetMs = asUtcEquivalent - utcGuess.getTime();
    return new Date(Date.UTC(y, m - 1, d, 0, 0, 0) - offsetMs);
  };

  let start: Date;
  let end: Date;
  if (period === 'daily') {
    start = zonedMidnightUtc(year, month, day);
    end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  } else if (period === 'weekly') {
    // Align with SQL date_trunc('week') + interval '7 days' (Monday start).
    const weekdayName = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'short',
    }).format(now);
    const weekdayMap: Record<string, number> = {
      Mon: 0,
      Tue: 1,
      Wed: 2,
      Thu: 3,
      Fri: 4,
      Sat: 5,
      Sun: 6,
    };
    const offset = weekdayMap[weekdayName] ?? 0;
    const monday = new Date(Date.UTC(year, month - 1, day));
    monday.setUTCDate(monday.getUTCDate() - offset);
    start = zonedMidnightUtc(
      monday.getUTCFullYear(),
      monday.getUTCMonth() + 1,
      monday.getUTCDate(),
    );
    end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  } else {
    start = zonedMidnightUtc(year, month, 1);
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    end = zonedMidnightUtc(nextYear, nextMonth, 1);
  }

  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
}

function eventTimestamp(lead: AffiliateMetricLeadInput): string {
  return (
    lead.source_occurred_at ??
    lead.accepted_at ??
    lead.sold_at ??
    lead.created_at
  );
}

function inPeriod(
  lead: AffiliateMetricLeadInput,
  start: string | null,
  end: string | null,
): boolean {
  if (!start && !end) return true;
  const ts = Date.parse(eventTimestamp(lead));
  if (Number.isNaN(ts)) return false;
  if (start && ts < Date.parse(start)) return false;
  if (end && ts >= Date.parse(end)) return false;
  return true;
}

function ensureRow(
  map: Map<string, AffiliateMetricBreakdown>,
  key: string,
  label: string,
): AffiliateMetricBreakdown {
  let row = map.get(key);
  if (!row) {
    row = {
      key,
      label,
      clicks: 0,
      sent: 0,
      accepted: 0,
      sold: 0,
      filtered: 0,
      payout: 0,
    };
    map.set(key, row);
  }
  return row;
}

function bump(
  map: Map<string, AffiliateMetricBreakdown>,
  key: string,
  label: string,
  status: LeadStatus,
  payout: number,
): void {
  const row = ensureRow(map, key, label);
  if (SENT_STATUSES.has(status)) row.sent += 1;
  if (status === 'accepted' || status === 'sold') row.accepted += 1;
  if (status === 'sold') {
    row.sold += 1;
    row.payout += payout;
  }
  if (status === 'filtered' || status === 'rejected') row.filtered += 1;
}

export type AffiliateMetricClickInput = {
  affiliate_id: string | null;
  campaign_id: string | null;
  landing_page_id: string | null;
  subid1?: string | null;
  subid2?: string | null;
  subid3?: string | null;
  created_at: string;
};

function clickInPeriod(createdAt: string, start: string | null, end: string | null): boolean {
  if (!start && !end) return true;
  const ts = Date.parse(createdAt);
  if (Number.isNaN(ts)) return false;
  if (start && ts < Date.parse(start)) return false;
  if (end && ts >= Date.parse(end)) return false;
  return true;
}

function clickLandingKey(
  click: AffiliateMetricClickInput,
  landingPageUrls: Readonly<Record<string, string>>,
): string {
  const mapped = click.landing_page_id ? landingPageUrls[click.landing_page_id] : undefined;
  const fromPage = mapped ? stripLandingUrl(mapped) : '';
  return fromPage || 'unknown';
}

function clickSubKey(click: AffiliateMetricClickInput, field: AffiliateSubidField): string {
  const raw = click[field];
  const value = typeof raw === 'string' ? raw.trim() : '';
  return value || 'direct';
}

function byActivity(a: AffiliateMetricBreakdown, b: AffiliateMetricBreakdown): number {
  return b.sent - a.sent || b.clicks - a.clicks || a.key.localeCompare(b.key);
}

/**
 * Add this affiliate's rotator clicks onto an aggregate. Lead totals stay as they are.
 * Clicks for any other affiliate id are ignored.
 */
export function addAffiliateClicks(
  aggregates: AffiliateDashboardAggregates,
  clicks: readonly AffiliateMetricClickInput[],
  options?: {
    subidField?: AffiliateSubidField;
    landingPageUrls?: Readonly<Record<string, string>>;
  },
): AffiliateDashboardAggregates {
  const subidField: AffiliateSubidField = isAffiliateSubidField(options?.subidField) ? options.subidField : 'subid2';
  const landingPageUrls = options?.landingPageUrls ?? {};
  const byCampaign = new Map(aggregates.by_campaign.map((row) => [row.key, { ...row, clicks: row.clicks ?? 0 }]));
  const byLanding = new Map(aggregates.by_landing_page.map((row) => [row.key, { ...row, clicks: row.clicks ?? 0 }]));
  const bySub = new Map(aggregates.by_sub_source.map((row) => [row.key, { ...row, clicks: row.clicks ?? 0 }]));
  let clickCount = 0;

  for (const click of clicks) {
    if (click.affiliate_id !== aggregates.affiliate_id) continue;
    if (!clickInPeriod(click.created_at, aggregates.period_start, aggregates.period_end)) continue;
    clickCount += 1;
    const campaignKey = click.campaign_id?.trim() || 'unknown';
    ensureRow(byCampaign, campaignKey, campaignKey).clicks += 1;
    const landingKey = clickLandingKey(click, landingPageUrls);
    ensureRow(byLanding, landingKey, landingKey).clicks += 1;
    const subKey = clickSubKey(click, subidField);
    ensureRow(bySub, subKey, subKey).clicks += 1;
  }

  return {
    ...aggregates,
    clicks: (aggregates.clicks ?? 0) + clickCount,
    by_campaign: [...byCampaign.values()].sort(byActivity),
    by_landing_page: [...byLanding.values()].sort(byActivity),
    by_sub_source: [...bySub.values()].sort(byActivity),
  };
}

/**
 * Aggregate lead projections for one affiliate. Never returns fields/customer data.
 * Caller must already scope leads to the authenticated affiliate_id.
 */
function landingGroupKey(
  lead: AffiliateMetricLeadInput,
  landingPageUrls: Readonly<Record<string, string>>,
): string {
  const rawUrl = lead.fields?.lp_url;
  const fromField = typeof rawUrl === 'string' ? stripLandingUrl(rawUrl) : '';
  if (fromField) return fromField;
  const pageId = lead.tracking?.landing_page_id;
  const mapped = pageId ? landingPageUrls[pageId] : undefined;
  const fromPage = mapped ? stripLandingUrl(mapped) : '';
  return fromPage || 'unknown';
}

function subidGroupKey(lead: AffiliateMetricLeadInput, field: AffiliateSubidField): string {
  const raw = lead.tracking?.[field];
  const value = typeof raw === 'string' ? raw.trim() : '';
  return value || 'direct';
}

export function aggregateAffiliateMetrics(input: {
  affiliate_id: string;
  period: AffiliateMetricPeriod;
  timezone: string;
  currency?: string;
  leads: AffiliateMetricLeadInput[];
  /** Rotator clicks for any affiliate. Only `affiliate_id` rows are counted. */
  clicks?: readonly AffiliateMetricClickInput[];
  /** Which tracking field groups `by_sub_source`. Defaults to subid2. */
  subidField?: AffiliateSubidField;
  /** destination_url by landing page id, used when a lead has no lp_url. */
  landingPageUrls?: Readonly<Record<string, string>>;
  now?: Date;
}): AffiliateDashboardAggregates {
  const bounds = periodBounds(input.period, input.timezone, input.now);
  const subidField: AffiliateSubidField = isAffiliateSubidField(input.subidField) ? input.subidField : 'subid2';
  const landingPageUrls = input.landingPageUrls ?? {};
  const scoped = input.leads.filter(
    (lead) =>
      lead.affiliate_id === input.affiliate_id &&
      inPeriod(lead, bounds.start, bounds.end),
  );

  let sent = 0;
  let accepted = 0;
  let sold = 0;
  let filtered = 0;
  let payout = 0;
  let currency = input.currency ?? 'USD';

  const byCampaign = new Map<string, AffiliateMetricBreakdown>();
  const byLanding = new Map<string, AffiliateMetricBreakdown>();
  const bySub = new Map<string, AffiliateMetricBreakdown>();

  for (const lead of scoped) {
    const amount = typeof lead.payout === 'number' ? lead.payout : 0;
    if (lead.currency) currency = lead.currency;

    if (SENT_STATUSES.has(lead.status)) sent += 1;
    if (lead.status === 'accepted' || lead.status === 'sold') accepted += 1;
    if (lead.status === 'sold') {
      sold += 1;
      payout += amount;
    }
    if (lead.status === 'filtered' || lead.status === 'rejected') filtered += 1;

    const campaignKey = lead.campaign_id ?? 'unknown';
    bump(byCampaign, campaignKey, campaignKey, lead.status, amount);

    const landingKey = landingGroupKey(lead, landingPageUrls);
    bump(byLanding, landingKey, landingKey, lead.status, amount);

    const subKey = subidGroupKey(lead, subidField);
    bump(bySub, subKey, subKey, lead.status, amount);
  }

  return addAffiliateClicks(
    {
      affiliate_id: input.affiliate_id,
      period: input.period,
      timezone: input.timezone,
      period_start: bounds.start,
      period_end: bounds.end,
      clicks: 0,
      sent,
      accepted,
      sold,
      filtered,
      payout,
      currency,
      sell_rate: computeSellRate(sold, accepted),
      by_campaign: [...byCampaign.values()],
      by_landing_page: [...byLanding.values()],
      by_sub_source: [...bySub.values()],
    },
    input.clicks ?? [],
    { subidField, landingPageUrls },
  );
}

/** Strip any accidental lead-detail keys from an aggregate payload. */
export function assertAggregateOnly(
  payload: Record<string, unknown>,
): { ok: true } | { ok: false; error: string } {
  const forbidden = [
    'fields',
    'customer',
    'email',
    'phone',
    'leads',
    'lead_id',
    'external_lead_id',
    'dynamic_fields',
  ];
  for (const key of forbidden) {
    if (key in payload) {
      return { ok: false, error: `Aggregate payload must not include '${key}'.` };
    }
  }
  return { ok: true };
}
