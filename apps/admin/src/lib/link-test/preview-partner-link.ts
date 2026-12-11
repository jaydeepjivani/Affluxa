/**
 * Read-only picture of a partner click: their redirect chain, the buyer URL
 * Affluxa would build, and the postbacks that affiliate would receive.
 * Does not insert a click, move rotator weights, or call the buyer site.
 */
import {
  buildRotatorRedirectUrl,
  businessDateForTimezone,
  generateClickId,
  getRotatorMemoryStore,
  isShortCode,
  selectSmoothWeightedDestination,
  type PostbackConfig,
  type RotatorMemoryStore,
} from '@affluxa/shared';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { createServiceClient } from '@/lib/supabase/service';
import { resolveRotatorClickCampaignId } from '@/lib/rotators/click-attribution';
import {
  dbGetRotatorBySlug,
  dbListCampaignIds,
  dbListCampaignRedirectMappings,
  dbListDestinationParams,
  dbListDestinations,
  resolvePublicEntityId,
} from '@/lib/rotators/supabase-rotator-repository';
import { listPostbackConfigs } from '@/lib/postbacks/postback-service';
import {
  followPartnerLink,
  macroFills,
  templateWarnings,
  type InboundTracking,
  type MacroFill,
  type PartnerHop,
} from './follow-partner-link';

export type PartnerPostbackPreview = {
  id: string;
  name: string;
  status: PostbackConfig['status'];
  http_method: PostbackConfig['http_method'];
  url_template: string;
  fire_on: PostbackConfig['fire_on'];
  fire_on_status: string[];
  warnings: string[];
};

export type PartnerLinkPreview = {
  direct: boolean;
  hops: PartnerHop[];
  inbound: InboundTracking;
  affluxaClickId: string;
  redirectUrl: string | null;
  redirectError: string | null;
  destinationLabel: string | null;
  affiliateId: string | null;
  affiliateName: string | null;
  campaignId: string | null;
  campaignName: string | null;
  fills: MacroFill[];
  postbacks: PartnerPostbackPreview[];
  warnings: string[];
};

type PreviewDeps = {
  hosts: readonly string[];
  fetchImpl?: typeof fetch;
  /** When set, destination selection uses this store and does not touch the database. */
  store?: RotatorMemoryStore;
  listPostbacks?: (affiliateId: string) => Promise<PostbackConfig[]>;
  namesFor?: (
    affiliateId: string | null,
    campaignId: string | null,
  ) => Promise<{ affiliate: string | null; campaign: string | null }>;
  /** The Affluxa URL was captured after their tracker redirected this browser. */
  fromPartnerBrowser?: boolean;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function asUuid(value: string | null): string | null {
  const raw = String(value ?? '').trim().toLowerCase();
  return UUID_RE.test(raw) ? raw : null;
}

async function resolveId(
  table: 'affiliate_companies' | 'campaigns',
  ref: string | null,
  useDb: boolean,
): Promise<string | null> {
  const uuid = asUuid(ref);
  if (uuid) return uuid;
  if (!useDb || !ref || !isShortCode(ref)) return null;
  return resolvePublicEntityId(table, ref);
}

async function defaultNames(affiliateId: string | null, campaignId: string | null) {
  if (!hasServiceRoleConfigured()) return { affiliate: null, campaign: null };
  const supabase = createServiceClient();
  const read = async (table: 'affiliate_companies' | 'campaigns', id: string | null) => {
    if (!id) return null;
    const { data } = await supabase.from(table).select('name').eq('id', id).maybeSingle();
    const name = data && typeof data.name === 'string' ? data.name : null;
    return name;
  };
  const [affiliate, campaign] = await Promise.all([
    read('affiliate_companies', affiliateId),
    read('campaigns', campaignId),
  ]);
  return { affiliate, campaign };
}

async function previewOnStore(
  store: RotatorMemoryStore,
  inbound: InboundTracking,
  affiliateId: string | null,
  campaignId: string | null,
): Promise<{ redirectUrl: string | null; redirectError: string | null; destinationLabel: string | null; clickId: string; campaignId: string | null }> {
  const rotator = store.getRotatorBySlug(inbound.slug);
  if (!rotator) {
    return { redirectUrl: null, redirectError: `No rotator uses the slug “${inbound.slug}”.`, destinationLabel: null, clickId: generateClickId(), campaignId };
  }
  if (rotator.status !== 'active') {
    return {
      redirectUrl: null,
      redirectError: `Rotator “${rotator.name}” is ${rotator.status}.`,
      destinationLabel: null,
      clickId: generateClickId(),
      campaignId,
    };
  }
  const destinations = store.listDestinations(rotator.id);
  const businessDate = businessDateForTimezone(new Date().toISOString(), rotator.timezone);
  const caps = new Map<string, number>();
  const weights: Record<string, number> = {};
  for (const dest of destinations) {
    caps.set(dest.id, store.caps.getAcceptedCount(rotator.id, dest.id, businessDate));
    weights[dest.id] = dest.current_weight;
  }
  const selected = selectSmoothWeightedDestination(destinations, caps, weights);
  if (!selected.ok) {
    return { redirectUrl: null, redirectError: selected.detail, destinationLabel: null, clickId: generateClickId(), campaignId };
  }
  const attached = (store.campaigns.get(rotator.id) ?? []).map((row) => row.campaign_id);
  const campaign = resolveRotatorClickCampaignId(campaignId, { exists: Boolean(campaignId), attachedCampaignIds: attached });
  const clickId = generateClickId();
  const mappings = (store.params.get(selected.destination.id) ?? []).map((row) => ({
    param_key: row.param_key,
    macro_template: row.macro_template,
  }));
  const rendered = buildRotatorRedirectUrl(selected.destination.destination_url, mappings, [], {
    affiliate_id: affiliateId,
    campaign_id: campaign,
    affiliate_code: isShortCode(inbound.affiliate_ref) ? inbound.affiliate_ref : null,
    campaign_code: isShortCode(inbound.campaign_ref) ? inbound.campaign_ref : null,
    rotator_id: rotator.id,
    rotator_code: rotator.short_code,
    click_id: clickId,
    subid: inbound.subid,
    subid1: inbound.subid1,
    subid2: inbound.subid2,
    subid3: inbound.subid3,
    source: inbound.source,
    destination_id: selected.destination.id,
    destination_code: selected.destination.short_code,
    landing_page_id: selected.destination.landing_page_id,
    timestamp: new Date().toISOString(),
  });
  if (!rendered.ok) {
    return { redirectUrl: null, redirectError: rendered.error, destinationLabel: selected.destination.label, clickId, campaignId: campaign };
  }
  return {
    redirectUrl: rendered.value,
    redirectError: null,
    destinationLabel: selected.destination.label,
    clickId,
    campaignId: campaign,
  };
}

async function acceptedCaps(rotatorId: string, destinationIds: string[], businessDate: string): Promise<Map<string, number>> {
  const caps = new Map<string, number>();
  for (const id of destinationIds) caps.set(id, 0);
  if (!destinationIds.length || !hasServiceRoleConfigured()) return caps;
  try {
    const { data } = await createServiceClient()
      .from('rotator_daily_stats')
      .select('destination_id, accepted_count')
      .eq('rotator_id', rotatorId)
      .eq('business_date', businessDate)
      .in('destination_id', destinationIds);
    for (const row of data ?? []) caps.set(String(row.destination_id), Number(row.accepted_count ?? 0));
  } catch {
    // A preview can still render with zero caps.
  }
  return caps;
}

async function landingPage(id: string | null): Promise<{ url: string | null; short_code: string | null }> {
  if (!id || !hasServiceRoleConfigured()) return { url: null, short_code: null };
  try {
    const { data } = await createServiceClient()
      .from('landing_pages')
      .select('destination_url, short_code')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();
    const row = data as { destination_url?: string; short_code?: string | null } | null;
    return {
      url: row?.destination_url ? String(row.destination_url) : null,
      short_code: isShortCode(row?.short_code) ? String(row?.short_code) : null,
    };
  } catch {
    return { url: null, short_code: null };
  }
}

async function shortCode(table: 'affiliate_companies' | 'campaigns', id: string | null, inboundCode: string | null): Promise<string | null> {
  if (isShortCode(inboundCode)) return inboundCode;
  if (!id || !hasServiceRoleConfigured()) return null;
  try {
    const { data } = await createServiceClient().from(table).select('short_code').eq('id', id).maybeSingle();
    const code = data && typeof data.short_code === 'string' ? data.short_code : null;
    return isShortCode(code) ? code : null;
  } catch {
    return null;
  }
}

async function previewOnDatabase(
  inbound: InboundTracking,
  affiliateId: string | null,
  campaignId: string | null,
): Promise<{ redirectUrl: string | null; redirectError: string | null; destinationLabel: string | null; clickId: string; campaignId: string | null }> {
  const rotator = await dbGetRotatorBySlug(inbound.slug);
  if (!rotator) {
    return { redirectUrl: null, redirectError: `No rotator uses the slug “${inbound.slug}”.`, destinationLabel: null, clickId: generateClickId(), campaignId };
  }
  if (rotator.status !== 'active') {
    return {
      redirectUrl: null,
      redirectError: `Rotator “${rotator.name}” is ${rotator.status}.`,
      destinationLabel: null,
      clickId: generateClickId(),
      campaignId,
    };
  }
  const destinations = (await dbListDestinations(rotator.id)) ?? [];
  const businessDate = businessDateForTimezone(new Date().toISOString(), rotator.timezone);
  const caps = await acceptedCaps(rotator.id, destinations.map((dest) => dest.id), businessDate);
  const weights: Record<string, number> = {};
  for (const dest of destinations) weights[dest.id] = dest.current_weight;
  const selected = selectSmoothWeightedDestination(destinations, caps, weights);
  if (!selected.ok) {
    return { redirectUrl: null, redirectError: selected.detail, destinationLabel: null, clickId: generateClickId(), campaignId };
  }
  const attached = await dbListCampaignIds(rotator.id);
  const campaign = resolveRotatorClickCampaignId(campaignId, {
    exists: Boolean(campaignId),
    attachedCampaignIds: attached,
  });
  const clickId = generateClickId();
  const paramRows = await dbListDestinationParams(selected.destination.id);
  const campaignMappings = await dbListCampaignRedirectMappings(campaign);
  const page = await landingPage(selected.destination.landing_page_id);
  const [affiliateCode, campaignCode] = await Promise.all([
    shortCode('affiliate_companies', affiliateId, inbound.affiliate_ref),
    shortCode('campaigns', campaign, inbound.campaign_ref),
  ]);
  const rendered = buildRotatorRedirectUrl(
    selected.destination.destination_url,
    paramRows.map((row) => ({ param_key: row.param_key, macro_template: row.macro_template })),
    campaignMappings,
    {
      affiliate_id: affiliateId,
      campaign_id: campaign,
      affiliate_code: affiliateCode,
      campaign_code: campaignCode,
      rotator_id: rotator.id,
      rotator_code: rotator.short_code,
      click_id: clickId,
      subid: inbound.subid,
      subid1: inbound.subid1,
      subid2: inbound.subid2,
      subid3: inbound.subid3,
      source: inbound.source,
      destination_id: selected.destination.id,
      destination_code: selected.destination.short_code,
      landing_page_id: selected.destination.landing_page_id,
      landing_page_code: page.short_code,
      timestamp: new Date().toISOString(),
    },
    page.url,
  );
  if (!rendered.ok) {
    return { redirectUrl: null, redirectError: rendered.error, destinationLabel: selected.destination.label, clickId, campaignId: campaign };
  }
  return {
    redirectUrl: rendered.value,
    redirectError: null,
    destinationLabel: selected.destination.label,
    clickId,
    campaignId: campaign,
  };
}

export async function previewPartnerLink(
  partnerUrl: string,
  deps: PreviewDeps,
): Promise<{ ok: true; value: PartnerLinkPreview } | { ok: false; error: string }> {
  const followed = await followPartnerLink(partnerUrl, deps.hosts, deps.fetchImpl);
  if (!followed.ok) return followed;

  const useDb = !deps.store && hasServiceRoleConfigured();
  const affiliateId = await resolveId('affiliate_companies', followed.inbound.affiliate_ref, useDb);
  let campaignId = await resolveId('campaigns', followed.inbound.campaign_ref, useDb);
  const destination = deps.store
    ? await previewOnStore(deps.store, followed.inbound, affiliateId, campaignId)
    : useDb
      ? await previewOnDatabase(followed.inbound, affiliateId, campaignId)
      : await previewOnStore(getRotatorMemoryStore(), followed.inbound, affiliateId, campaignId);
  campaignId = destination.campaignId;

  const warnings: string[] = [];
  const hops = deps.fromPartnerBrowser && followed.direct
    ? [{
        url: followed.inbound.href,
        status: null,
        note: 'Captured after their tracker redirected this browser. Their platform recorded the click. Affluxa did not count one.',
      }]
    : followed.hops;
  if (followed.direct && !deps.fromPartnerBrowser) {
    warnings.push('Their dashboard link is the one to test. An Affluxa assignment link does not create a click on their platform, so they will reject the postback.');
  }
  if (!affiliateId) warnings.push('affiliate_id on the arrived link did not match a partner, so no postback can be fired.');
  if (followed.inbound.params.some((param) => param.key === 'sub5' || param.key === 'subid5')) {
    warnings.push('sub5 is not stored on a click and will not appear on a postback.');
  }

  const list = deps.listPostbacks ?? (async (affiliateId: string) => {
    const listed = await listPostbackConfigs({ affiliate_id: affiliateId });
    return listed.ok ? listed.value : [];
  });
  const configs = affiliateId ? await list(affiliateId) : [];
  const postbacks = configs
    .filter((config) => !config.campaign_id || config.campaign_id === campaignId)
    .map((config) => ({
      id: config.id,
      name: config.name,
      status: config.status,
      http_method: config.http_method,
      url_template: config.url_template,
      fire_on: config.fire_on,
      fire_on_status: [...(config.fire_on_status ?? [])],
      warnings: templateWarnings(config.url_template, followed.inbound),
    }));
  if (affiliateId && !postbacks.length) {
    warnings.push('This partner has no active postback for this campaign.');
  }

  const names = await (deps.namesFor ?? defaultNames)(affiliateId, campaignId);
  const fills = macroFills(followed.inbound, {
    click_id: destination.clickId,
    affiliate_id: affiliateId,
    campaign_id: campaignId,
    sub1: followed.inbound.subid1 || followed.inbound.subid,
    sub2: followed.inbound.subid2,
    sub3: followed.inbound.subid3,
  });

  return {
    ok: true,
    value: {
      direct: followed.direct && !deps.fromPartnerBrowser,
      hops,
      inbound: followed.inbound,
      affluxaClickId: destination.clickId,
      redirectUrl: destination.redirectUrl,
      redirectError: destination.redirectError,
      destinationLabel: destination.destinationLabel,
      affiliateId,
      affiliateName: names.affiliate,
      campaignId,
      campaignName: names.campaign,
      fills,
      postbacks,
      warnings,
    },
  };
}
