/**
 * Service-role persistence for tracking link generations (ADR-049).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/service';

export type TrackingLinkRecord = {
  id: string;
  affiliate_id: string;
  campaign_id: string;
  landing_page_id: string | null;
  base_url: string;
  generated_url: string;
  click_id: string;
  params: Record<string, string>;
  created_by: string | null;
  created_at: string;
};

function client(): SupabaseClient {
  return createServiceClient();
}

function asUuidOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  )
    ? value
    : null;
}

function mapRow(row: Record<string, unknown>): TrackingLinkRecord {
  const params =
    row.params && typeof row.params === 'object' && !Array.isArray(row.params)
      ? (row.params as Record<string, string>)
      : {};
  return {
    id: String(row.id),
    affiliate_id: String(row.affiliate_id),
    campaign_id: String(row.campaign_id),
    landing_page_id:
      row.landing_page_id == null ? null : String(row.landing_page_id),
    base_url: String(row.base_url ?? ''),
    generated_url: String(row.generated_url ?? ''),
    click_id: String(row.click_id ?? ''),
    params,
    created_by: row.created_by == null ? null : String(row.created_by),
    created_at: String(row.created_at),
  };
}

export async function dbListTrackingLinks(filter?: {
  affiliate_id?: string;
  campaign_id?: string;
}): Promise<TrackingLinkRecord[] | null> {
  try {
    let query = client()
      .from('tracking_link_generations')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(500);
    if (filter?.affiliate_id) query = query.eq('affiliate_id', filter.affiliate_id);
    if (filter?.campaign_id) query = query.eq('campaign_id', filter.campaign_id);
    const { data, error } = await query;
    if (error || !data) return null;
    return (data as Record<string, unknown>[]).map(mapRow);
  } catch {
    return null;
  }
}

export async function dbInsertTrackingLink(
  record: TrackingLinkRecord,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { error } = await client().from('tracking_link_generations').insert({
      id: record.id,
      affiliate_id: record.affiliate_id,
      campaign_id: record.campaign_id,
      landing_page_id: asUuidOrNull(record.landing_page_id),
      base_url: record.base_url,
      generated_url: record.generated_url,
      click_id: record.click_id,
      params: record.params,
      created_by: asUuidOrNull(record.created_by),
      created_at: record.created_at,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : 'Failed to persist tracking link.',
    };
  }
}
