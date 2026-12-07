import { createClient } from '@/lib/supabase/server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type NamedRef = { id: string; name: string };

function idsOf(values: string[]): string[] {
  return [...new Set(values.filter((id) => UUID.test(id)))].slice(0, 200);
}

/** Names for the affiliate and campaign ids already stored on the rows being shown. */
export async function loadRecordNames(
  affiliateIds: string[],
  campaignIds: string[],
): Promise<{ affiliates: NamedRef[]; campaigns: NamedRef[] }> {
  const affiliates = idsOf(affiliateIds);
  const campaigns = idsOf(campaignIds);
  if (!affiliates.length && !campaigns.length) return { affiliates: [], campaigns: [] };
  try {
    const supabase = await createClient();
    const [affiliateRows, campaignRows] = await Promise.all([
      affiliates.length
        ? supabase.from('affiliate_companies').select('id, name, legal_name').in('id', affiliates)
        : Promise.resolve({ data: [] as Array<{ id: string; name: string | null; legal_name: string | null }> }),
      campaigns.length
        ? supabase.from('campaigns').select('id, name').in('id', campaigns)
        : Promise.resolve({ data: [] as Array<{ id: string; name: string | null }> }),
    ]);
    return {
      affiliates: (affiliateRows.data ?? []).map((row) => ({
        id: String(row.id),
        name: String(row.name || row.legal_name || '').trim(),
      })),
      campaigns: (campaignRows.data ?? []).map((row) => ({
        id: String(row.id),
        name: String(row.name || '').trim(),
      })),
    };
  } catch {
    return { affiliates: [], campaigns: [] };
  }
}
