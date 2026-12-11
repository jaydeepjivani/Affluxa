import {
  AFFILIATE_SUBID_FIELDS,
  computeSellRate,
  isAffiliateMetricPeriod,
  isAffiliateSubidField,
  type AffiliateDashboardAggregates,
  type AffiliateInvoiceSummary,
  type AffiliateMetricBreakdown,
  type AffiliateMetricPeriod,
  type AffiliateOwnLinks,
  type AffiliateSubidField,
  type PostbackConfig,
  type PostbackLog,
} from '@affluxa/shared';

/**
 * Pure helpers for /portal/dashboard. Everything here works on aggregates and counts —
 * never lead rows, lead ids or customer fields.
 */

export const PORTAL_PERIODS: ReadonlyArray<{ value: AffiliateMetricPeriod; label: string; name: string }> = [
  { value: 'daily', label: 'Today', name: 'today' },
  { value: 'weekly', label: 'This week', name: 'this week' },
  { value: 'monthly', label: 'This month', name: 'this month' },
  { value: 'all_time', label: 'All time', name: 'all time' },
];

export type BreakdownKind = 'campaign' | 'landing_page' | 'sub_source';

export const PORTAL_BREAKDOWNS: ReadonlyArray<{ value: BreakdownKind; label: string; column: string }> = [
  { value: 'campaign', label: 'By campaign', column: 'Campaign' },
  { value: 'landing_page', label: 'By landing page', column: 'Landing page' },
  { value: 'sub_source', label: 'By sub source', column: 'Sub source' },
];

/** Same fallback as the service / API: anything unknown is "daily". */
export function portalPeriod(raw: string | null | undefined): AffiliateMetricPeriod {
  return isAffiliateMetricPeriod(raw ?? null) ? (raw as AffiliateMetricPeriod) : 'daily';
}

export function portalBreakdown(raw: string | null | undefined): BreakdownKind {
  return PORTAL_BREAKDOWNS.some((option) => option.value === raw) ? (raw as BreakdownKind) : 'campaign';
}

export const PORTAL_SUBIDS: ReadonlyArray<{ value: AffiliateSubidField; label: string }> = AFFILIATE_SUBID_FIELDS.map((value) => ({
  value,
  label: value,
}));

/** Missing or unknown values group by subid2. */
export function portalSubid(raw: string | null | undefined): AffiliateSubidField {
  return isAffiliateSubidField(raw) ? raw : 'subid2';
}

export function dashboardHref(period: AffiliateMetricPeriod, by: BreakdownKind, sub: AffiliateSubidField = 'subid2'): string {
  const params = new URLSearchParams({ period });
  if (by !== 'campaign') params.set('by', by);
  if (by === 'sub_source' && sub !== 'subid2') params.set('sub', sub);
  return `/portal/dashboard?${params.toString()}`;
}

export function isEmptyDashboard(
  aggregates: Pick<AffiliateDashboardAggregates, 'sent' | 'accepted' | 'sold' | 'filtered' | 'payout'> & { clicks?: number },
): boolean {
  return (
    (aggregates.clicks ?? 0) === 0 &&
    aggregates.sent === 0 &&
    aggregates.accepted === 0 &&
    aggregates.sold === 0 &&
    aggregates.filtered === 0 &&
    aggregates.payout === 0
  );
}

const shortId = (value: string) => (value.length > 12 ? `${value.slice(0, 8)}…` : value);

export type BreakdownRow = {
  key: string;
  label: string;
  /** Secondary line, e.g. a short id when no name is known. */
  sub: string | null;
  clicks: number;
  sent: number;
  accepted: number;
  sold: number;
  filtered: number;
  payout: number;
  sellRate: number | null;
};

function rowsFor(aggregates: AffiliateDashboardAggregates, kind: BreakdownKind): AffiliateMetricBreakdown[] {
  if (kind === 'landing_page') return aggregates.by_landing_page;
  if (kind === 'sub_source') return aggregates.by_sub_source;
  return aggregates.by_campaign;
}

/**
 * Breakdown rows with readable labels. Campaign keys are campaign ids; names come from the
 * affiliate's own assigned campaigns (listAffiliateOwnLinks) when available.
 */
export function breakdownRows(
  aggregates: AffiliateDashboardAggregates,
  kind: BreakdownKind,
  campaignNames: Readonly<Record<string, string>> = {},
): BreakdownRow[] {
  return rowsFor(aggregates, kind).map((row) => {
    let label = row.label || row.key;
    let sub: string | null = null;
    if (kind === 'campaign') {
      const name = campaignNames[row.key];
      if (row.key === 'unknown') label = 'Unattributed';
      else if (name) label = name;
      else {
        label = 'Campaign';
        sub = shortId(row.key);
      }
    } else if (kind === 'landing_page') {
      label = !row.key || row.key === 'unknown' ? 'No landing page' : row.key;
    } else if (row.key === 'direct') {
      label = 'Direct';
      sub = 'No sub ID';
    }
    return {
      key: row.key,
      label,
      sub,
      clicks: row.clicks ?? 0,
      sent: row.sent,
      accepted: row.accepted,
      sold: row.sold,
      filtered: row.filtered,
      payout: row.payout,
      sellRate: computeSellRate(row.sold, row.accepted),
    };
  });
}

export type PostbackHealth = {
  endpoints: number;
  active: number;
  /** Delivery attempts (success + failed) in the window; skipped/duplicate are not attempts. */
  attempts: number;
  delivered: number;
  failed: number;
  rate: number | null;
  lastFailureAt: string | null;
  lastFailureStatus: number | null;
  days: number;
};

/** Counts only: no log rows (they carry external lead ids) leave this function. */
export function postbackHealth(
  configs: Pick<PostbackConfig, 'status'>[],
  logs: Pick<PostbackLog, 'outcome' | 'created_at' | 'response_status'>[],
  now: Date = new Date(),
  days = 7,
): PostbackHealth {
  const since = now.getTime() - days * 86_400_000;
  let delivered = 0;
  let failed = 0;
  let lastFailureAt: string | null = null;
  let lastFailureStatus: number | null = null;
  for (const log of logs) {
    const at = Date.parse(log.created_at);
    if (Number.isNaN(at) || at < since || at > now.getTime()) continue;
    if (log.outcome === 'success') delivered += 1;
    else if (log.outcome === 'failed') {
      failed += 1;
      if (!lastFailureAt || at > Date.parse(lastFailureAt)) {
        lastFailureAt = log.created_at;
        lastFailureStatus = log.response_status;
      }
    }
  }
  const attempts = delivered + failed;
  return {
    endpoints: configs.length,
    active: configs.filter((config) => config.status === 'active').length,
    attempts,
    delivered,
    failed,
    rate: attempts ? delivered / attempts : null,
    lastFailureAt,
    lastFailureStatus,
    days,
  };
}

export type DashboardQuickLink = { key: string; name: string; kind: string; url: string };

/** Partner dashboard shows assigned campaign links only. Rotator rows stay off this card. */
export function dashboardCampaignLinks(ownLinks: AffiliateOwnLinks, limit = 3): DashboardQuickLink[] {
  return ownLinks.campaigns.slice(0, limit).map((link) => ({
    key: `c:${link.campaign_id}`,
    name: link.campaign_name,
    kind: 'Campaign link',
    url: link.tracking_url,
  }));
}

/** Most recent invoice by billing period end, then creation time. */
export function latestInvoice<T extends Pick<AffiliateInvoiceSummary, 'period_end' | 'created_at'>>(invoices: T[]): T | null {
  if (!invoices.length) return null;
  return [...invoices].sort((a, b) => b.period_end.localeCompare(a.period_end) || b.created_at.localeCompare(a.created_at))[0];
}

export const INVOICE_STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  awaiting_upload: 'Awaiting your upload',
  uploaded: 'Uploaded',
  under_review: 'Under review',
  approved: 'Approved',
  rejected: 'Rejected',
  paid: 'Paid',
};

export const INVOICE_STATUS_TONE: Record<string, string> = {
  draft: 'tone-draft',
  awaiting_upload: 'tone-paused',
  uploaded: 'tone-draft',
  under_review: 'tone-draft',
  approved: 'tone-active',
  rejected: 'tone-bad',
  paid: 'tone-active',
};
