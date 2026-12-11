import {
  getRotatorMemoryStore,
  summarizeAffiliateClicks,
  summarizeDomainClicks,
  type AffiliateMetricClickInput,
  type DomainClickBreakdown,
  type DomainClickRow,
} from '@affluxa/shared';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { createServiceClient } from '@/lib/supabase/service';

function inBounds(createdAt: string, start: string | null, end: string | null): boolean {
  const ms = Date.parse(createdAt);
  if (Number.isNaN(ms)) return false;
  if (start && ms < Date.parse(start)) return false;
  if (end && ms >= Date.parse(end)) return false;
  return true;
}

async function rowsFromDatabase(filter: { affiliateId?: string; affiliateIds?: string[]; start: string | null; end: string | null }): Promise<DomainClickRow[] | null> {
  if (!hasServiceRoleConfigured()) return null;
  if (filter.affiliateIds && filter.affiliateIds.length === 0) return [];
  try {
    const supabase = createServiceClient();
    let query = supabase
      .from('rotator_clicks')
      .select('tracking_domain_id, tracking_hostname, affiliate_id, campaign_id, created_at')
      .not('tracking_domain_id', 'is', null);
    if (filter.affiliateId) query = query.eq('affiliate_id', filter.affiliateId);
    else if (filter.affiliateIds?.length) query = query.in('affiliate_id', filter.affiliateIds);
    if (filter.start) query = query.gte('created_at', filter.start);
    if (filter.end) query = query.lt('created_at', filter.end);
    const { data, error } = await query;
    if (error || !data) return null;
    return data.map((row) => ({
      tracking_domain_id: (row.tracking_domain_id as string | null) ?? null,
      tracking_hostname: (row.tracking_hostname as string | null) ?? null,
      affiliate_id: (row.affiliate_id as string | null) ?? null,
      campaign_id: (row.campaign_id as string | null) ?? null,
    }));
  } catch {
    return null;
  }
}

function rowsFromMemory(filter: { affiliateId?: string; affiliateIds?: string[]; start: string | null; end: string | null }): DomainClickRow[] {
  const allowed = filter.affiliateIds ? new Set(filter.affiliateIds) : null;
  return getRotatorMemoryStore()
    .clicks.filter((click) => inBounds(click.created_at, filter.start, filter.end))
    .filter((click) => Boolean(click.tracking_domain_id))
    .filter((click) => (filter.affiliateId ? click.affiliate_id === filter.affiliateId : true))
    .filter((click) => (allowed ? click.affiliate_id != null && allowed.has(click.affiliate_id) : true))
    .map((click) => ({
      tracking_domain_id: click.tracking_domain_id ?? null,
      tracking_hostname: click.tracking_hostname ?? null,
      affiliate_id: click.affiliate_id,
      campaign_id: click.campaign_id,
    }));
}

export async function domainClickBreakdown(
  bounds: { start: string | null; end: string | null },
  affiliateIds?: string[],
): Promise<DomainClickBreakdown[]> {
  const fromDb = await rowsFromDatabase({ start: bounds.start, end: bounds.end, affiliateIds });
  const rows = fromDb ?? rowsFromMemory({ start: bounds.start, end: bounds.end, affiliateIds });
  return summarizeDomainClicks(rows);
}

/**
 * Every rotator click for one affiliate in the dashboard period.
 * Returns null when the database cannot be read. The caller keeps lead totals.
 */
export async function affiliatePerformanceClicks(
  affiliateId: string,
  bounds: { start: string | null; end: string | null },
): Promise<{ clicks: AffiliateMetricClickInput[]; landingPageUrls: Record<string, string> } | null> {
  if (!hasServiceRoleConfigured()) return null;
  try {
    const supabase = createServiceClient();
    const pageSize = 1000;
    const clicks: AffiliateMetricClickInput[] = [];
    for (let from = 0; from < 20000; from += pageSize) {
      let query = supabase
        .from('rotator_clicks')
        .select('affiliate_id, campaign_id, landing_page_id, subid1, subid2, subid3, created_at')
        .eq('affiliate_id', affiliateId)
        .order('created_at', { ascending: true })
        .range(from, from + pageSize - 1);
      if (bounds.start) query = query.gte('created_at', bounds.start);
      if (bounds.end) query = query.lt('created_at', bounds.end);
      const { data, error } = await query;
      if (error || !data) return null;
      for (const row of data) {
        clicks.push({
          affiliate_id: row.affiliate_id == null ? null : String(row.affiliate_id),
          campaign_id: row.campaign_id == null ? null : String(row.campaign_id),
          landing_page_id: row.landing_page_id == null ? null : String(row.landing_page_id),
          subid1: row.subid1 == null ? null : String(row.subid1),
          subid2: row.subid2 == null ? null : String(row.subid2),
          subid3: row.subid3 == null ? null : String(row.subid3),
          created_at: String(row.created_at),
        });
      }
      if (data.length < pageSize) break;
    }

    const pageIds = [...new Set(clicks.map((click) => click.landing_page_id).filter((id): id is string => Boolean(id)))];
    const landingPageUrls: Record<string, string> = {};
    if (pageIds.length) {
      const { data, error } = await supabase.from('landing_pages').select('id, destination_url').in('id', pageIds);
      if (!error && data) {
        for (const row of data) {
          if (row.destination_url) landingPageUrls[String(row.id)] = String(row.destination_url);
        }
      }
    }
    return { clicks, landingPageUrls };
  } catch {
    return null;
  }
}

export async function affiliateClickCounts(
  affiliateId: string,
): Promise<Record<string, number>> {
  const fromDb = await rowsFromDatabase({ affiliateId, start: null, end: null });
  const rows = fromDb ?? rowsFromMemory({ affiliateId, start: null, end: null });
  return Object.fromEntries(summarizeAffiliateClicks(rows, affiliateId).map((row) => [row.campaign_id, row.clicks]));
}
