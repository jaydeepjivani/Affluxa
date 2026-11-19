import { listCampaigns } from '@/lib/campaigns/campaign-service';
import { createClient } from '@/lib/supabase/server';
import type { AffiliateRef, CampaignRef } from './assignment-view';

export type CampaignsResult = { ok: true; value: CampaignRef[] } | { ok: false; error: string };

/**
 * Affiliates (id, name, status — ordered by name) and the first 100 campaigns:
 * the same queries /assignments/new has always used to fill its pickers.
 */
export async function loadAssignmentRefs(): Promise<{ affiliates: AffiliateRef[]; campaigns: CampaignsResult }> {
  const supabase = await createClient();
  const [{ data: affiliates }, campaigns] = await Promise.all([
    supabase.from('affiliate_companies').select('id, name, status').order('name', { ascending: true }),
    listCampaigns({ pageSize: '100' }),
  ]);
  return {
    affiliates: (affiliates ?? []).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      status: String(row.status),
    })),
    campaigns: campaigns.ok
      ? {
          ok: true,
          value: campaigns.value.items.map((campaign) => ({
            id: campaign.id,
            name: campaign.name,
            status: campaign.status,
            payout_amount: campaign.payout_amount,
            payout_currency: campaign.payout_currency,
            payout_model: campaign.payout_model,
          })),
        }
      : { ok: false, error: campaigns.error },
  };
}
