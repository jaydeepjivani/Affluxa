import { randomUUID } from 'node:crypto';
import {
  buildRotatorRedirectUrl,
  type CampaignRedirectMapping,
  buildRotatorAnalytics,
  businessDateForTimezone,
  generateClickId,
  isShortCode,
  selectSmoothWeightedDestination,
  type RotatorAnalyticsSummary,
  type RotatorCampaignAssignment,
  type RotatorClickRecord,
  type RotatorDestinationParamRecord,
  type RotatorDestinationRecord,
  type RotatorRecord,
  type SelectionResult,
} from '@affluxa/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/service';
import { normalizeOptionalUuid, resolveRotatorClickCampaignId } from './click-attribution';

function mapRotator(row: Record<string, unknown>): RotatorRecord {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    slug: String(row.slug ?? ''),
    status: row.status as RotatorRecord['status'],
    timezone: String(row.timezone ?? 'UTC'),
    notes: String(row.notes ?? ''),
    short_code: row.short_code == null ? null : String(row.short_code),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function mapDestination(row: Record<string, unknown>): RotatorDestinationRecord {
  return {
    id: String(row.id),
    rotator_id: String(row.rotator_id),
    landing_page_id: String(row.landing_page_id),
    label: String(row.label ?? ''),
    weight: Number(row.weight ?? 1),
    daily_cap: row.daily_cap == null ? null : Number(row.daily_cap),
    status: row.status as RotatorDestinationRecord['status'],
    is_fallback: Boolean(row.is_fallback),
    current_weight: Number(row.current_weight ?? 0),
    sort_order: Number(row.sort_order ?? 0),
    destination_url: String(row.destination_url),
    short_code: row.short_code == null ? null : String(row.short_code),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function client(): SupabaseClient {
  return createServiceClient();
}

async function rowExists(table: 'campaigns' | 'affiliate_companies', id: string): Promise<boolean> {
  try {
    const { data, error } = await client().from(table).select('id').eq('id', id).maybeSingle();
    return !error && Boolean(data);
  } catch {
    return false;
  }
}

export async function dbListRotators(): Promise<RotatorRecord[] | null> {
  try {
    const { data, error } = await client()
      .from('rotators')
      .select('*')
      .is('deleted_at', null)
      .order('name', { ascending: true });
    if (error || !data) return null;
    return (data as Record<string, unknown>[]).map(mapRotator);
  } catch {
    return null;
  }
}

export type ActiveRotatorOfferRow = {
  id: string;
  name: string;
  slug: string;
  campaign_id: string;
};

/** Active rotators with each attached campaign id. Null when the query fails. */
export async function dbListActiveRotatorOffers(): Promise<ActiveRotatorOfferRow[] | null> {
  try {
    const { data, error } = await client()
      .from('rotators')
      .select('id, name, slug, status, rotator_campaigns(campaign_id)')
      .eq('status', 'active');
    if (error || !data) return null;
    const offers: ActiveRotatorOfferRow[] = [];
    for (const row of data as Array<Record<string, unknown>>) {
      const links = Array.isArray(row.rotator_campaigns) ? row.rotator_campaigns : [];
      for (const link of links as Array<Record<string, unknown>>) {
        const campaign_id = String(link.campaign_id ?? '');
        if (!campaign_id) continue;
        offers.push({
          id: String(row.id),
          name: String(row.name ?? ''),
          slug: String(row.slug ?? ''),
          campaign_id,
        });
      }
    }
    return offers;
  } catch {
    return null;
  }
}

export async function dbGetRotator(id: string): Promise<RotatorRecord | null> {
  try {
    const { data, error } = await client()
      .from('rotators')
      .select('*')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();
    if (error || !data) return null;
    return mapRotator(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function dbGetRotatorBySlug(
  slug: string,
): Promise<RotatorRecord | null> {
  try {
    const { data, error } = await client()
      .from('rotators')
      .select('*')
      .eq('slug', slug)
      .is('deleted_at', null)
      .maybeSingle();
    if (error || !data) return null;
    return mapRotator(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function dbListDestinations(
  rotatorId: string,
): Promise<RotatorDestinationRecord[] | null> {
  try {
    const { data, error } = await client()
      .from('rotator_destinations')
      .select('*')
      .eq('rotator_id', rotatorId)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true });
    if (error || !data) return null;
    return (data as Record<string, unknown>[]).map(mapDestination);
  } catch {
    return null;
  }
}

export async function dbListCampaignIds(rotatorId: string): Promise<string[]> {
  try {
    const { data, error } = await client()
      .from('rotator_campaigns')
      .select('campaign_id')
      .eq('rotator_id', rotatorId);
    if (error || !data) return [];
    return data.map((row) => String(row.campaign_id));
  } catch {
    return [];
  }
}

export async function dbInsertRotator(
  record: RotatorRecord,
  campaignIds: string[],
): Promise<{ ok: true; short_code: string | null } | { ok: false; error: string }> {
  try {
    const supabase = client();
    const { error } = await supabase.from('rotators').insert({
      id: record.id,
      name: record.name,
      slug: record.slug,
      status: record.status,
      timezone: record.timezone,
      notes: record.notes,
      short_code: record.short_code ?? null,
      created_at: record.created_at,
      updated_at: record.updated_at,
    });
    if (error) {
      if (/unique|duplicate/i.test(error.message)) {
        return { ok: false, error: 'slug already exists.' };
      }
      return { ok: false, error: error.message };
    }
    if (campaignIds.length) {
      const { error: campErr } = await supabase.from('rotator_campaigns').insert(
        campaignIds.map((campaign_id) => ({
          rotator_id: record.id,
          campaign_id,
          created_at: record.created_at,
        })),
      );
      if (campErr) return { ok: false, error: campErr.message };
    }
    const { data: stored } = await supabase.from('rotators').select('short_code').eq('id', record.id).maybeSingle();
    const short_code = isShortCode((stored as { short_code?: string } | null)?.short_code)
      ? String((stored as { short_code: string }).short_code)
      : record.short_code ?? null;
    return { ok: true, short_code };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to persist rotator.',
    };
  }
}

export async function dbUpdateRotator(
  record: RotatorRecord,
  campaignIds: string[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const supabase = client();
    const { error } = await supabase
      .from('rotators')
      .update({
        name: record.name,
        slug: record.slug,
        status: record.status,
        timezone: record.timezone,
        notes: record.notes,
        updated_at: record.updated_at,
      })
      .eq('id', record.id);
    if (error) {
      if (/unique|duplicate/i.test(error.message)) {
        return { ok: false, error: 'slug already exists.' };
      }
      return { ok: false, error: error.message };
    }
    await supabase.from('rotator_campaigns').delete().eq('rotator_id', record.id);
    if (campaignIds.length) {
      const { error: campErr } = await supabase.from('rotator_campaigns').insert(
        campaignIds.map((campaign_id) => ({
          rotator_id: record.id,
          campaign_id,
          created_at: record.updated_at,
        })),
      );
      if (campErr) return { ok: false, error: campErr.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to update rotator.',
    };
  }
}

export async function dbUpsertDestination(
  record: RotatorDestinationRecord,
): Promise<{ ok: true; short_code: string | null } | { ok: false; error: string }> {
  try {
    const { error } = await client().from('rotator_destinations').upsert({
      id: record.id,
      rotator_id: record.rotator_id,
      landing_page_id: record.landing_page_id,
      label: record.label,
      weight: record.weight,
      daily_cap: record.daily_cap,
      status: record.status,
      is_fallback: record.is_fallback,
      current_weight: record.current_weight,
      sort_order: record.sort_order,
      destination_url: record.destination_url,
      short_code: record.short_code ?? null,
      created_at: record.created_at,
      updated_at: record.updated_at,
    });
    if (error) return { ok: false, error: error.message };
    const { data: stored } = await client().from('rotator_destinations').select('short_code').eq('id', record.id).maybeSingle();
    const short_code = isShortCode((stored as { short_code?: string } | null)?.short_code)
      ? String((stored as { short_code: string }).short_code)
      : record.short_code ?? null;
    return { ok: true, short_code };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : 'Failed to persist destination.',
    };
  }
}

export async function dbReplaceDestinationParams(
  destinationId: string,
  rows: RotatorDestinationParamRecord[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const supabase = client();
    await supabase
      .from('rotator_destination_params')
      .delete()
      .eq('destination_id', destinationId);
    if (rows.length) {
      const { error } = await supabase.from('rotator_destination_params').insert(
        rows.map((row) => ({
          id: row.id,
          destination_id: row.destination_id,
          param_key: row.param_key,
          macro_template: row.macro_template,
          sort_order: row.sort_order,
        })),
      );
      if (error) return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to persist params.',
    };
  }
}

async function dbLandingPage(landingPageId: string | null | undefined): Promise<{ url: string | null; short_code: string | null }> {
  if (!landingPageId) return { url: null, short_code: null };
  try {
    const { data, error } = await client()
      .from('landing_pages')
      .select('destination_url, short_code')
      .eq('id', landingPageId)
      .is('deleted_at', null)
      .maybeSingle();
    if (error || !data) return { url: null, short_code: null };
    const row = data as { destination_url?: string; short_code?: string | null };
    return {
      url: String(row.destination_url ?? '') || null,
      short_code: isShortCode(row.short_code) ? String(row.short_code) : null,
    };
  } catch {
    return { url: null, short_code: null };
  }
}

/** UUID as-is, or the row id behind a 9-digit public code. Null when it does not resolve. */
export async function resolvePublicEntityId(
  table: 'affiliate_companies' | 'campaigns',
  value: string | null | undefined,
): Promise<string | null> {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (normalizeOptionalUuid(raw)) return normalizeOptionalUuid(raw);
  if (!isShortCode(raw)) return null;
  try {
    const { data, error } = await client()
      .from(table)
      .select('id')
      .eq('short_code', raw)
      .is('deleted_at', null)
      .maybeSingle();
    if (error || !data) return null;
    return normalizeOptionalUuid(String((data as { id?: string }).id ?? ''));
  } catch {
    return null;
  }
}

async function readShortCode(
  table: 'affiliate_companies' | 'campaigns' | 'rotators' | 'rotator_destinations' | 'landing_pages',
  id: string | null,
): Promise<string | null> {
  if (!id) return null;
  try {
    const { data, error } = await client().from(table).select('short_code').eq('id', id).maybeSingle();
    if (error || !data) return null;
    const code = String((data as { short_code?: string | null }).short_code ?? '');
    return isShortCode(code) ? code : null;
  } catch {
    return null;
  }
}

/**
 * Campaign parameter rows used on a click. Active profiles win. When none are
 * active, the newest draft is used so a mapped profile still reaches the landing page.
 */
export async function dbListCampaignRedirectMappings(campaignId: string | null): Promise<CampaignRedirectMapping[]> {
  if (!campaignId) return [];
  try {
    const supabase = client();
    const { data: profiles, error } = await supabase
      .from('campaign_parameter_profiles')
      .select('id, status, updated_at')
      .eq('campaign_id', campaignId)
      .in('status', ['active', 'draft'])
      .is('deleted_at', null)
      .order('updated_at', { ascending: false });
    if (error || !profiles?.length) return [];
    const rows = profiles as Array<{ id: string; status: string }>;
    const active = rows.filter((row) => row.status === 'active');
    const chosen = active.length ? active : rows.slice(0, 1);
    const ids = chosen.map((row) => String(row.id));
    const { data: mappings, error: mapError } = await supabase
      .from('campaign_parameter_mappings')
      .select('destination_param, source_key, macro_template, landing_page_id, sort_order')
      .in('profile_id', ids)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true });
    if (mapError || !mappings) return [];
    return (mappings as Array<Record<string, unknown>>).map((row) => ({
      destination_param: String(row.destination_param ?? ''),
      source_key: String(row.source_key ?? ''),
      macro_template: (row.macro_template as string | null) ?? null,
      landing_page_id: (row.landing_page_id as string | null) ?? null,
      sort_order: Number(row.sort_order ?? 0),
    }));
  } catch {
    return [];
  }
}

export async function dbListDestinationParams(
  destinationId: string,
): Promise<RotatorDestinationParamRecord[]> {
  try {
    const { data, error } = await client()
      .from('rotator_destination_params')
      .select('*')
      .eq('destination_id', destinationId)
      .order('sort_order', { ascending: true });
    if (error || !data) return [];
    return data.map((row) => ({
      id: String(row.id),
      destination_id: String(row.destination_id),
      param_key: String(row.param_key),
      macro_template: String(row.macro_template),
      sort_order: Number(row.sort_order ?? 0),
    }));
  } catch {
    return [];
  }
}

async function loadAcceptedCaps(
  rotatorId: string,
  destinationIds: string[],
  businessDate: string,
): Promise<Map<string, number>> {
  const caps = new Map<string, number>();
  for (const id of destinationIds) caps.set(id, 0);
  if (!destinationIds.length) return caps;
  try {
    const { data } = await client()
      .from('rotator_daily_stats')
      .select('destination_id, accepted_count')
      .eq('rotator_id', rotatorId)
      .eq('business_date', businessDate)
      .in('destination_id', destinationIds);
    for (const row of data ?? []) {
      caps.set(String(row.destination_id), Number(row.accepted_count ?? 0));
    }
  } catch {
    // leave zeros
  }
  return caps;
}

async function bumpDailyClick(
  rotatorId: string,
  destinationId: string,
  businessDate: string,
  isFallback: boolean,
): Promise<void> {
  const supabase = client();
  const { data: existing } = await supabase
    .from('rotator_daily_stats')
    .select('click_count, fallback_click_count, accepted_count, sold_count')
    .eq('rotator_id', rotatorId)
    .eq('destination_id', destinationId)
    .eq('business_date', businessDate)
    .maybeSingle();

  const click_count = Number(existing?.click_count ?? 0) + 1;
  const fallback_click_count =
    Number(existing?.fallback_click_count ?? 0) + (isFallback ? 1 : 0);

  await supabase.from('rotator_daily_stats').upsert(
    {
      rotator_id: rotatorId,
      destination_id: destinationId,
      business_date: businessDate,
      accepted_count: Number(existing?.accepted_count ?? 0),
      sold_count: Number(existing?.sold_count ?? 0),
      click_count,
      fallback_click_count,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'rotator_id,destination_id,business_date' },
  );
}

export async function dbResolveRedirect(input: {
  slug: string;
  affiliate_id?: string | null;
  campaign_id?: string | null;
  subid?: string | null;
  subid1?: string | null;
  subid2?: string | null;
  subid3?: string | null;
  source?: string | null;
  user_agent?: string | null;
  now?: string;
  tracking_domain_id?: string | null;
  tracking_hostname?: string | null;
  affiliate_code?: string | null;
  campaign_code?: string | null;
}): Promise<SelectionResult & { click?: RotatorClickRecord; redirect_url?: string }> {
  const now = input.now ?? new Date().toISOString();
  const rotator = await dbGetRotatorBySlug(input.slug);
  if (!rotator) {
    return { ok: false, error: 'unavailable', detail: 'Rotator not found.' };
  }
  if (rotator.status !== 'active') {
    return {
      ok: false,
      error: 'rotator_inactive',
      detail: `Rotator status is ${rotator.status}.`,
    };
  }

  const destinations = (await dbListDestinations(rotator.id)) ?? [];
  const businessDate = businessDateForTimezone(now, rotator.timezone);
  const caps = await loadAcceptedCaps(
    rotator.id,
    destinations.map((d) => d.id),
    businessDate,
  );
  const priorWeights: Record<string, number> = {};
  for (const dest of destinations) {
    priorWeights[dest.id] = dest.current_weight;
  }

  const selected = selectSmoothWeightedDestination(
    destinations,
    caps,
    priorWeights,
  );
  if (!selected.ok) return selected;

  const supabase = client();
  for (const dest of destinations) {
    const nextWeight = selected.current_weights[dest.id] ?? dest.current_weight;
    await supabase
      .from('rotator_destinations')
      .update({ current_weight: nextWeight, updated_at: now })
      .eq('id', dest.id);
  }

  const click_id = generateClickId();
  const attachedCampaignIds = await dbListCampaignIds(rotator.id);
  const requestedCampaignId = normalizeOptionalUuid(input.campaign_id)
    ?? (await resolvePublicEntityId('campaigns', input.campaign_id));
  const campaign_id = resolveRotatorClickCampaignId(requestedCampaignId, {
    exists: requestedCampaignId ? await rowExists('campaigns', requestedCampaignId) : false,
    attachedCampaignIds,
  });
  const requestedAffiliateId = normalizeOptionalUuid(input.affiliate_id)
    ?? (await resolvePublicEntityId('affiliate_companies', input.affiliate_id));
  const affiliate_id =
    requestedAffiliateId && (await rowExists('affiliate_companies', requestedAffiliateId))
      ? requestedAffiliateId
      : null;
  const paramRows = await dbListDestinationParams(selected.destination.id);
  const campaignMappings = await dbListCampaignRedirectMappings(campaign_id);
  const landingPage = await dbLandingPage(selected.destination.landing_page_id);
  const affiliateCode = isShortCode(input.affiliate_code)
    ? String(input.affiliate_code)
    : await readShortCode('affiliate_companies', affiliate_id);
  const campaignCode = isShortCode(input.campaign_code)
    ? String(input.campaign_code)
    : await readShortCode('campaigns', campaign_id);
  const rendered = buildRotatorRedirectUrl(
    selected.destination.destination_url,
    paramRows.map((m) => ({
      param_key: m.param_key,
      macro_template: m.macro_template,
    })),
    campaignMappings,
    {
      affiliate_id,
      campaign_id,
      affiliate_code: affiliateCode,
      campaign_code: campaignCode,
      rotator_id: rotator.id,
      rotator_code: rotator.short_code,
      click_id,
      subid: input.subid,
      subid1: input.subid1,
      subid2: input.subid2,
      subid3: input.subid3,
      source: input.source,
      destination_id: selected.destination.id,
      destination_code: selected.destination.short_code,
      landing_page_id: selected.destination.landing_page_id,
      landing_page_code: landingPage.short_code,
      timestamp: now,
    },
    landingPage.url,
  );
  if (!rendered.ok) {
    return { ok: false, error: 'unavailable', detail: rendered.error };
  }

  const click: RotatorClickRecord = {
    id: randomUUID(),
    click_id,
    rotator_id: rotator.id,
    destination_id: selected.destination.id,
    landing_page_id: selected.destination.landing_page_id,
    campaign_id,
    affiliate_id,
    is_fallback: selected.used_fallback,
    redirect_url: rendered.value,
    business_date: businessDate,
    subid: input.subid ?? null,
    subid1: input.subid1 ?? null,
    subid2: input.subid2 ?? null,
    subid3: input.subid3 ?? null,
    source: input.source ?? null,
    user_agent: input.user_agent ?? null,
    created_at: now,
    tracking_domain_id: input.tracking_domain_id ?? null,
    tracking_hostname: input.tracking_hostname ?? null,
  };

  const clickRow: {
    id: string;
    click_id: string;
    rotator_id: string;
    destination_id: string;
    landing_page_id: string | null;
    campaign_id: string | null;
    affiliate_id: string | null;
    is_fallback: boolean;
    redirect_url: string;
    business_date: string;
    subid: string | null;
    subid1: string | null;
    subid2: string | null;
    subid3: string | null;
    source: string | null;
    user_agent: string | null;
    created_at: string;
    tracking_domain_id: string | null;
    tracking_hostname: string | null;
  } = {
    id: click.id,
    click_id: click.click_id,
    rotator_id: click.rotator_id,
    destination_id: click.destination_id,
    landing_page_id: click.landing_page_id,
    campaign_id: click.campaign_id,
    affiliate_id: click.affiliate_id,
    is_fallback: click.is_fallback,
    redirect_url: click.redirect_url,
    business_date: click.business_date,
    subid: click.subid,
    subid1: click.subid1,
    subid2: click.subid2,
    subid3: click.subid3,
    source: click.source,
    user_agent: click.user_agent,
    created_at: click.created_at,
    tracking_domain_id: input.tracking_domain_id ?? null,
    tracking_hostname: input.tracking_hostname ?? null,
  };
  let clickErr: { message: string } | null = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const inserted = await supabase.from('rotator_clicks').insert(clickRow);
    clickErr = inserted.error;
    if (!clickErr) break;
    if (clickErr.message.includes('rotator_clicks_campaign_id_fkey')) {
      clickRow.campaign_id = null;
      click.campaign_id = null;
      continue;
    }
    if (clickErr.message.includes('rotator_clicks_affiliate_id_fkey')) {
      clickRow.affiliate_id = null;
      click.affiliate_id = null;
      continue;
    }
    if (clickErr.message.includes('rotator_clicks_landing_page_id_fkey')) {
      clickRow.landing_page_id = null;
      continue;
    }
    if (/tracking_domain_id|tracking_hostname/.test(clickErr.message)) {
      clickRow.tracking_domain_id = null;
      clickRow.tracking_hostname = null;
      const legacy = { ...clickRow };
      delete (legacy as { tracking_domain_id?: string | null }).tracking_domain_id;
      delete (legacy as { tracking_hostname?: string | null }).tracking_hostname;
      const retried = await supabase.from('rotator_clicks').insert(legacy);
      clickErr = retried.error;
      break;
    }
    break;
  }
  if (clickErr) {
    return { ok: false, error: 'unavailable', detail: clickErr.message };
  }

  await bumpDailyClick(
    rotator.id,
    selected.destination.id,
    businessDate,
    selected.used_fallback,
  );

  return { ...selected, click, redirect_url: rendered.value };
}

export async function dbRotatorAnalytics(
  rotatorId: string,
  businessDate: string,
): Promise<RotatorAnalyticsSummary | null> {
  const rotator = await dbGetRotator(rotatorId);
  if (!rotator) return null;
  const destinations = (await dbListDestinations(rotatorId)) ?? [];
  try {
    const supabase = client();
    const { data: stats } = await supabase
      .from('rotator_daily_stats')
      .select('*')
      .eq('rotator_id', rotatorId)
      .eq('business_date', businessDate);

    const byDest = new Map(
      (stats ?? []).map((row) => [String(row.destination_id), row]),
    );
    const clickStats = destinations.map((d) => ({
      destination_id: d.id,
      is_fallback: d.is_fallback,
      clicks: Number(byDest.get(d.id)?.click_count ?? 0),
    }));
    const conversionStats = destinations.map((d) => ({
      destination_id: d.id,
      accepted: Number(byDest.get(d.id)?.accepted_count ?? 0),
      sold: Number(byDest.get(d.id)?.sold_count ?? 0),
    }));
    return buildRotatorAnalytics({
      rotator_id: rotatorId,
      business_date: businessDate,
      timezone: rotator.timezone,
      destinations: destinations.map((d) => ({
        id: d.id,
        label: d.label,
        is_fallback: d.is_fallback,
        weight: d.weight,
        daily_cap: d.daily_cap,
      })),
      clicks: clickStats,
      conversions: conversionStats,
    });
  } catch {
    return null;
  }
}

type ClickRollup = {
  total_clicks: number;
  total_accepted: number;
  total_sold: number;
  fallback_clicks: number;
};

function withCreatedAt<T>(query: T, start: string | null, end: string | null): T {
  let next = query as { gte: (column: string, value: string) => typeof next; lt: (column: string, value: string) => typeof next };
  if (start) next = next.gte('created_at', start);
  if (end) next = next.lt('created_at', end);
  return next as T;
}

function withBusinessDates<T>(query: T, fromDate: string | null, toDate: string | null): T {
  let next = query as { gte: (column: string, value: string) => typeof next; lte: (column: string, value: string) => typeof next };
  if (fromDate) next = next.gte('business_date', fromDate);
  if (toDate) next = next.lte('business_date', toDate);
  return next as T;
}

async function countSoldWithClick(
  supabase: ReturnType<typeof client>,
  input: { start: string | null; end: string | null; affiliateIds?: string[] },
): Promise<number> {
  let query = supabase
    .from('leads')
    .select('id', { count: 'exact', head: true })
    .is('deleted_at', null)
    .eq('status', 'sold')
    .neq('tracking->>click_id', '');
  if (input.affiliateIds?.length) query = query.in('affiliate_id', input.affiliateIds);
  if (input.start) query = query.gte('sold_at', input.start);
  if (input.end) query = query.lt('sold_at', input.end);
  const { count, error } = await query;
  if (error) return 0;
  return count ?? 0;
}

async function countAcceptedForAffiliates(
  supabase: ReturnType<typeof client>,
  input: { start: string | null; end: string | null; affiliateIds: string[] },
): Promise<number> {
  let clickQuery = supabase.from('rotator_clicks').select('click_id').in('affiliate_id', input.affiliateIds).limit(5_000);
  clickQuery = withCreatedAt(clickQuery, input.start, input.end);
  const { data, error } = await clickQuery;
  if (error || !data?.length) return 0;
  const ids = data.map((row) => String(row.click_id)).filter(Boolean);
  let total = 0;
  for (let index = 0; index < ids.length; index += 200) {
    const slice = ids.slice(index, index + 200);
    let query = supabase
      .from('rotator_conversions')
      .select('id', { count: 'exact', head: true })
      .eq('event_type', 'lead.accepted')
      .in('click_id', slice);
    if (input.start) query = query.gte('counted_at', input.start);
    if (input.end) query = query.lt('counted_at', input.end);
    const result = await query;
    if (!result.error) total += result.count ?? 0;
  }
  return total;
}

/**
 * Platform click totals for the dashboard period.
 * Click rows (created_at) are the source of truth. Daily stats supply accepted.
 * Sold comes from leads that carry a click, because daily sold_count is not incremented.
 */
export async function dbPlatformRotatorRollup(input: {
  start: string | null;
  end: string | null;
  fromDate: string | null;
  toDate: string | null;
  affiliateIds?: string[];
}): Promise<ClickRollup | null> {
  try {
    if (input.affiliateIds && input.affiliateIds.length === 0) {
      return { total_clicks: 0, fallback_clicks: 0, total_accepted: 0, total_sold: 0 };
    }
    const supabase = client();
    let clicksQuery = supabase.from('rotator_clicks').select('id', { count: 'exact', head: true });
    let fallbackQuery = supabase.from('rotator_clicks').select('id', { count: 'exact', head: true }).eq('is_fallback', true);
    if (input.affiliateIds) {
      clicksQuery = clicksQuery.in('affiliate_id', input.affiliateIds);
      fallbackQuery = fallbackQuery.in('affiliate_id', input.affiliateIds);
    }
    const clicks = await withCreatedAt(clicksQuery, input.start, input.end);
    const fallback = await withCreatedAt(fallbackQuery, input.start, input.end);
    if (input.affiliateIds) {
      if (clicks.error && fallback.error) return null;
      const [total_accepted, total_sold] = await Promise.all([
        countAcceptedForAffiliates(supabase, { start: input.start, end: input.end, affiliateIds: input.affiliateIds }),
        countSoldWithClick(supabase, input),
      ]);
      return {
        total_clicks: clicks.count ?? 0,
        fallback_clicks: fallback.count ?? 0,
        total_accepted,
        total_sold,
      };
    }
    const stats = await withBusinessDates(
      supabase.from('rotator_daily_stats').select('click_count, fallback_click_count, accepted_count, sold_count'),
      input.fromDate,
      input.toDate,
    );
    if (clicks.error && stats.error) return null;
    let statClicks = 0;
    let statFallback = 0;
    let total_accepted = 0;
    let total_sold = 0;
    for (const row of stats.data ?? []) {
      statClicks += Number(row.click_count ?? 0);
      statFallback += Number(row.fallback_click_count ?? 0);
      total_accepted += Number(row.accepted_count ?? 0);
      total_sold += Number(row.sold_count ?? 0);
    }
    const soldFromLeads = await countSoldWithClick(supabase, input);
    return {
      total_clicks: clicks.error ? statClicks : (clicks.count ?? 0),
      fallback_clicks: fallback.error ? statFallback : (fallback.count ?? 0),
      total_accepted,
      total_sold: Math.max(total_sold, soldFromLeads),
    };
  } catch {
    return null;
  }
}

/** Seed memory store from DB for analytics rollups when SR configured. */
export async function hydrateRotatorsIntoMemory(store: {
  rotators: Map<string, RotatorRecord>;
  destinations: Map<string, RotatorDestinationRecord>;
  campaigns: Map<string, RotatorCampaignAssignment[]>;
  reset: () => void;
}): Promise<'db' | 'memory'> {
  const rows = await dbListRotators();
  if (!rows || rows.length === 0) return 'memory';
  store.reset();
  for (const rotator of rows) {
    store.rotators.set(rotator.id, rotator);
    const destinations = (await dbListDestinations(rotator.id)) ?? [];
    for (const dest of destinations) {
      store.destinations.set(dest.id, dest);
    }
    const campaignIds = await dbListCampaignIds(rotator.id);
    store.campaigns.set(
      rotator.id,
      campaignIds.map((campaign_id) => ({
        rotator_id: rotator.id,
        campaign_id,
        created_at: rotator.created_at,
      })),
    );
  }
  return 'db';
}
