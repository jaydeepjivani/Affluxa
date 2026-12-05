import { affiliateListGate, resolvePartnerScope } from '@/lib/affiliates/partner-scope';
import { resolveCampaignHostScope } from '@/lib/campaigns/campaign-host-scope';
import { listCampaignsForActor } from '@/lib/campaigns/campaign-service';
import { readVerifiedUser } from '@/lib/auth/verified-user';
import { createClient } from '@/lib/supabase/server';
import type { AffiliateRef, CampaignRef } from './assignment-view';
import { readRefCache, writeRefCache } from './ref-cache';

export type CampaignsResult = { ok: true; value: CampaignRef[]; total: number } | { ok: false; error: string };

const CAMPAIGN_REF_COLS = 'id, name, status, payout_amount, payout_currency, payout_model, hostname, short_code';

function toCampaignRef(row: Record<string, unknown>): CampaignRef {
  return {
    id: String(row.id),
    name: String(row.name),
    status: row.status as CampaignRef['status'],
    payout_amount: row.payout_amount == null ? null : Number(row.payout_amount),
    payout_currency: String(row.payout_currency),
    payout_model: row.payout_model as CampaignRef['payout_model'],
    short_code: row.short_code == null ? null : String(row.short_code),
  };
}

/**
 * Campaigns referenced by assignments but outside the first page of listCampaigns,
 * so the list can still show their names and payout defaults.
 */
export async function loadMissingCampaignRefs(known: CampaignRef[], ids: string[]): Promise<CampaignRef[]> {
  const have = new Set(known.map((campaign) => campaign.id));
  const missing = [...new Set(ids)].filter((id) => !have.has(id)).slice(0, 200);
  if (!missing.length) return known;
  try {
    const supabase = await createClient();
    const scope = await resolveCampaignHostScope();
    const { data } = await supabase.from('campaigns').select(CAMPAIGN_REF_COLS).in('id', missing);
    const rows = (data ?? []).filter((row) => {
      if (scope.mode === 'all') return true;
      if (scope.mode === 'none') return false;
      return String((row as { hostname?: string }).hostname ?? '') === scope.hostname;
    });
    return [...known, ...rows.map((row) => toCampaignRef(row as Record<string, unknown>))];
  } catch {
    return known;
  }
}

/**
 * Affiliates (id, name, status — ordered by name) and the first 100 campaigns:
 * the same queries /assignments/new has always used to fill its pickers.
 */
const REF_TTL_MS = 30_000;

export async function loadAssignmentRefs(): Promise<{ affiliates: AffiliateRef[]; campaigns: CampaignsResult }> {
  const supabase = await createClient();
  const user = await readVerifiedUser(supabase);
  const cacheKey = user ? `refs:${user.id}` : null;
  if (cacheKey) {
    const cached = readRefCache<{ affiliates: AffiliateRef[]; campaigns: CampaignsResult }>(cacheKey, REF_TTL_MS);
    if (cached) return cached;
  }
  const gate = affiliateListGate(await resolvePartnerScope());
  let affiliateQuery = supabase.from('affiliate_companies').select('id, name, status, short_code').order('name', { ascending: true });
  if (gate.kind === 'eq') affiliateQuery = affiliateQuery.eq('id', gate.id);
  if (gate.kind === 'in') affiliateQuery = affiliateQuery.in('id', gate.ids);
  const [{ data: affiliates }, campaigns] = await Promise.all([
    gate.kind === 'empty' ? Promise.resolve({ data: [] }) : affiliateQuery,
    listCampaignsForActor({ pageSize: '100' }),
  ]);
  const value: { affiliates: AffiliateRef[]; campaigns: CampaignsResult } = {
    affiliates: (affiliates ?? []).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      status: String(row.status),
      short_code: row.short_code == null ? null : String(row.short_code),
    })),
    campaigns: campaigns.ok
      ? {
          ok: true,
          total: campaigns.value.total,
          value: campaigns.value.items.map((campaign) => ({
            id: campaign.id,
            name: campaign.name,
            status: campaign.status,
            payout_amount: campaign.payout_amount,
            payout_currency: campaign.payout_currency,
            payout_model: campaign.payout_model,
            short_code: campaign.short_code ?? null,
          })),
        }
      : { ok: false, error: campaigns.error },
  };
  if (cacheKey) writeRefCache(cacheKey, value);
  return value;
}
