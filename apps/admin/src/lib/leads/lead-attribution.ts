import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { createServiceClient } from '@/lib/supabase/service';

/** Affluxa record resolved from a rotator click. */
export type NamedCode = {
  name: string;
  id: string;
  shortCode: string | null;
};

export type ClickAttribution = {
  campaign: NamedCode | null;
  partner: NamedCode | null;
  rotator: NamedCode | null;
  destination: NamedCode | null;
};

export const EMPTY_ATTRIBUTION: ClickAttribution = {
  campaign: null,
  partner: null,
  rotator: null,
  destination: null,
};

const PUBLIC_CODE = /^[1-9][0-9]{8}$/;

export function publicCode(value: unknown): string | null {
  const code = value == null ? '' : String(value).trim();
  return PUBLIC_CODE.test(code) ? code : null;
}

/** Company name, then legal name, when the click names an affiliate. */
export function partnerLabel(name: unknown, legalName: unknown): string {
  const company = String(name ?? '').trim();
  const legal = String(legalName ?? '').trim();
  return company || legal;
}

type NameRow = { name: string; shortCode: string | null };

export function namedCode(id: string | null | undefined, names: Map<string, NameRow>): NamedCode | null {
  if (!id) return null;
  const row = names.get(id);
  return {
    name: row?.name?.trim() || '-',
    id,
    shortCode: row?.shortCode ?? null,
  };
}

type ClickIds = {
  click_id: string;
  campaign_id: string | null;
  affiliate_id: string | null;
  rotator_id: string | null;
  destination_id: string | null;
};

function pickStored(
  id: string | null,
  fromClick: NamedCode | null,
  names: Map<string, NameRow>,
): NamedCode | null {
  if (!id) return fromClick;
  if (fromClick?.id === id && !names.has(id)) return fromClick;
  return namedCode(id, names);
}

/** Prefer the campaign and affiliate stored on the lead. Click lookup still supplies rotator and destination. */
export function overlayStoredAttribution(
  base: ClickAttribution,
  lead: { campaign_id: string | null; affiliate_id: string | null },
  names: { campaigns: Map<string, NameRow>; partners: Map<string, NameRow> },
): ClickAttribution {
  return {
    ...base,
    campaign: pickStored(lead.campaign_id, base.campaign, names.campaigns),
    partner: pickStored(lead.affiliate_id, base.partner, names.partners),
  };
}

export function attributionFromClick(
  click: Omit<ClickIds, 'click_id'>,
  names: {
    campaigns: Map<string, NameRow>;
    partners: Map<string, NameRow>;
    rotators: Map<string, NameRow>;
    destinations: Map<string, NameRow>;
  },
): ClickAttribution {
  return {
    campaign: namedCode(click.campaign_id, names.campaigns),
    partner: namedCode(click.affiliate_id, names.partners),
    rotator: namedCode(click.rotator_id, names.rotators),
    destination: namedCode(click.destination_id, names.destinations),
  };
}

function uniqueIds(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value && value.trim())))];
}

async function loadNameMap(
  supabase: ReturnType<typeof createServiceClient>,
  table: 'campaigns' | 'rotators',
  ids: string[],
): Promise<Map<string, NameRow>> {
  const map = new Map<string, NameRow>();
  if (!ids.length) return map;
  const { data, error } = await supabase.from(table).select('id, name, short_code').in('id', ids);
  if (error || !data) return map;
  for (const row of data) {
    map.set(String(row.id), {
      name: String(row.name ?? '').trim(),
      shortCode: publicCode(row.short_code),
    });
  }
  return map;
}

/**
 * Resolve Affluxa campaign, partner, rotator and destination for click ids
 * recorded on rotator_clicks. Missing clicks are omitted from the map.
 */
export async function loadClickAttributions(
  clickIds: Array<string | null | undefined>,
): Promise<Record<string, ClickAttribution>> {
  const ids = uniqueIds(clickIds).slice(0, 200);
  if (!ids.length || !hasServiceRoleConfigured()) return {};
  try {
    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from('rotator_clicks')
      .select('click_id, campaign_id, affiliate_id, rotator_id, destination_id')
      .in('click_id', ids);
    if (error || !data?.length) return {};

    const clicks = data.map((row) => ({
      click_id: String(row.click_id),
      campaign_id: row.campaign_id == null ? null : String(row.campaign_id),
      affiliate_id: row.affiliate_id == null ? null : String(row.affiliate_id),
      rotator_id: row.rotator_id == null ? null : String(row.rotator_id),
      destination_id: row.destination_id == null ? null : String(row.destination_id),
    }));

    const [campaigns, rotators, partners, destinations] = await Promise.all([
      loadNameMap(supabase, 'campaigns', uniqueIds(clicks.map((row) => row.campaign_id))),
      loadNameMap(supabase, 'rotators', uniqueIds(clicks.map((row) => row.rotator_id))),
      (async () => {
        const affiliateIds = uniqueIds(clicks.map((row) => row.affiliate_id));
        const map = new Map<string, NameRow>();
        if (!affiliateIds.length) return map;
        const { data: rows, error: affiliateError } = await supabase
          .from('affiliate_companies')
          .select('id, name, legal_name, short_code')
          .in('id', affiliateIds);
        if (affiliateError || !rows) return map;
        for (const row of rows) {
          map.set(String(row.id), {
            name: partnerLabel(row.name, row.legal_name),
            shortCode: publicCode(row.short_code),
          });
        }
        return map;
      })(),
      (async () => {
        const destinationIds = uniqueIds(clicks.map((row) => row.destination_id));
        const map = new Map<string, NameRow>();
        if (!destinationIds.length) return map;
        const { data: rows, error: destinationError } = await supabase
          .from('rotator_destinations')
          .select('id, label, short_code')
          .in('id', destinationIds);
        if (destinationError || !rows) return map;
        for (const row of rows) {
          map.set(String(row.id), {
            name: String(row.label ?? '').trim(),
            shortCode: publicCode(row.short_code),
          });
        }
        return map;
      })(),
    ]);

    const resolved: Record<string, ClickAttribution> = {};
    for (const click of clicks) {
      resolved[click.click_id] = attributionFromClick(click, { campaigns, partners, rotators, destinations });
    }
    return resolved;
  } catch {
    return {};
  }
}
