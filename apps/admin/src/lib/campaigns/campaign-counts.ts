import { CAMPAIGN_STATUSES, sanitizeCampaignSearch } from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';

/**
 * Campaign totals per status for the same search listCampaigns applies (name,
 * vertical, category, external ID). Reads only the status column; null on error.
 */
export async function countCampaignsByStatus(q?: string): Promise<Record<string, number> | null> {
  try {
    const supabase = await createClient();
    let query = supabase.from('campaigns').select('status').is('deleted_at', null);
    const term = q ? sanitizeCampaignSearch(q) : '';
    if (term) {
      query = query.or(
        `name.ilike.%${term}%,vertical.ilike.%${term}%,category.ilike.%${term}%,external_campaign_id.ilike.%${term}%`,
      );
    }
    const { data, error } = await query;
    if (error) return null;
    const counts: Record<string, number> = Object.fromEntries(CAMPAIGN_STATUSES.map((status) => [status, 0]));
    for (const row of data ?? []) {
      const status = String((row as { status: unknown }).status);
      if (status in counts) counts[status] += 1;
    }
    return counts;
  } catch {
    return null;
  }
}
