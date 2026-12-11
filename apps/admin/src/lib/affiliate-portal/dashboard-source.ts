import {
  LEAD_STATUSES,
  aggregateAffiliateMetrics,
  periodBounds,
  type AffiliateDashboardAggregates,
  type AffiliateMetricLeadInput,
  type AffiliateMetricPeriod,
  type AffiliateSubidField,
  type LeadStatus,
} from '@affluxa/shared';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { createServiceClient } from '@/lib/supabase/service';
import { affiliatePerformanceClicks } from '@/lib/tracking-domains/click-stats';

const LEAD_PAGE = 1000;

function isLeadStatus(value: string): value is LeadStatus {
  return (LEAD_STATUSES as readonly string[]).includes(value);
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return null;
}

/** Keep only the landing URL. Customer fields never enter the aggregate. */
export function toDashboardLead(row: Record<string, unknown>): AffiliateMetricLeadInput | null {
  const affiliateId = typeof row.affiliate_id === 'string' ? row.affiliate_id : '';
  const status = typeof row.status === 'string' ? row.status : '';
  const createdAt = typeof row.created_at === 'string' ? row.created_at : '';
  if (!affiliateId || !createdAt || !isLeadStatus(status)) return null;
  const fields = row.fields;
  const lpUrl =
    fields && typeof fields === 'object' && typeof (fields as { lp_url?: unknown }).lp_url === 'string'
      ? (fields as { lp_url: string }).lp_url
      : '';
  const tracking = row.tracking && typeof row.tracking === 'object' ? (row.tracking as AffiliateMetricLeadInput['tracking']) : {};
  return {
    affiliate_id: affiliateId,
    campaign_id: typeof row.campaign_id === 'string' ? row.campaign_id : null,
    status,
    payout: asNumber(row.payout),
    currency: typeof row.currency === 'string' ? row.currency.trim() : null,
    tracking,
    source_occurred_at: typeof row.source_occurred_at === 'string' ? row.source_occurred_at : null,
    accepted_at: typeof row.accepted_at === 'string' ? row.accepted_at : null,
    sold_at: typeof row.sold_at === 'string' ? row.sold_at : null,
    created_at: createdAt,
    fields: lpUrl ? { lp_url: lpUrl } : null,
  };
}

async function loadAffiliateLeads(affiliateId: string): Promise<AffiliateMetricLeadInput[] | null> {
  try {
    const supabase = createServiceClient();
    const leads: AffiliateMetricLeadInput[] = [];
    for (let from = 0; from < 20000; from += LEAD_PAGE) {
      const { data, error } = await supabase
        .from('leads')
        .select('affiliate_id, campaign_id, status, payout, currency, tracking, fields, source_occurred_at, accepted_at, sold_at, created_at')
        .eq('affiliate_id', affiliateId)
        .is('deleted_at', null)
        .order('created_at', { ascending: true })
        .range(from, from + LEAD_PAGE - 1);
      if (error || !data) return null;
      for (const row of data) {
        const lead = toDashboardLead(row as Record<string, unknown>);
        if (lead) leads.push(lead);
      }
      if (data.length < LEAD_PAGE) break;
    }
    return leads;
  } catch {
    return null;
  }
}

/**
 * Totals for one affiliate record, read with the service role.
 * Used when the dashboard database function cannot answer.
 * The same email on another company is a different id and is not queried.
 */
export async function loadDashboardFromDatabase(input: {
  affiliateId: string;
  period: AffiliateMetricPeriod;
  timezone: string;
  currency: string;
  subid: AffiliateSubidField;
}): Promise<AffiliateDashboardAggregates | null> {
  if (!hasServiceRoleConfigured()) return null;
  const bounds = periodBounds(input.period, input.timezone);
  const [leads, clicks] = await Promise.all([
    loadAffiliateLeads(input.affiliateId),
    affiliatePerformanceClicks(input.affiliateId, bounds),
  ]);
  if (!leads && !clicks) return null;
  const aggregates = aggregateAffiliateMetrics({
    affiliate_id: input.affiliateId,
    period: input.period,
    timezone: input.timezone,
    currency: input.currency,
    leads: leads ?? [],
    clicks: clicks?.clicks ?? [],
    subidField: input.subid,
    landingPageUrls: clicks?.landingPageUrls ?? {},
  });
  return aggregates;
}
