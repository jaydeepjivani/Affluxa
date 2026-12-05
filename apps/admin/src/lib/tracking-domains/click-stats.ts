import { getRotatorMemoryStore, summarizeAffiliateClicks, summarizeDomainClicks, type DomainClickBreakdown, type DomainClickRow } from '@affluxa/shared';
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

export async function affiliateClickCounts(
  affiliateId: string,
): Promise<Record<string, number>> {
  const fromDb = await rowsFromDatabase({ affiliateId, start: null, end: null });
  const rows = fromDb ?? rowsFromMemory({ affiliateId, start: null, end: null });
  return Object.fromEntries(summarizeAffiliateClicks(rows, affiliateId).map((row) => [row.campaign_id, row.clicks]));
}
