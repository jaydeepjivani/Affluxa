import {
  auditChangeMetadata,
  businessDateForTimezone,
  getRotatorMemoryStore,
  isShortCode,
  sanitizeRotatorSearch,
  type RotatorAnalyticsSummary,
  type RotatorDestinationRecord,
  type RotatorRecord,
  validateRotatorDestinationWrite,
  validateRotatorMacroTemplate,
} from '@affluxa/shared';
import { anyCampaignHiddenFromActor } from '@/lib/campaigns/campaign-host-scope';
import { createClient } from '@/lib/supabase/server';
import { gatePublicClick } from '@/lib/tracking-domains/domain-service';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import {
  dbGetRotator,
  dbInsertRotator,
  dbListCampaignIds,
  dbListDestinations,
  dbListActiveRotatorOffers,
  dbListRotators,
  dbReplaceDestinationParams,
  dbResolveRedirect,
  resolvePublicEntityId,
  dbRotatorAnalytics,
  dbUpdateRotator,
  dbUpsertDestination,
} from './supabase-rotator-repository';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function writeAudit(
  actorId: string,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  try {
    const supabase = await createClient();
    await supabase.from('admin_audit_logs').insert({
      actor_id: actorId,
      action,
      resource_type: 'rotator',
      resource_id: resourceId,
      metadata,
    });
  } catch {
    // best-effort when DB unavailable (ADR-019)
  }
}

export async function listRotators(options?: {
  status?: string;
  q?: string;
}): Promise<ServiceResult<RotatorRecord[]>> {
  let rows: RotatorRecord[] | null = null;
  if (hasServiceRoleConfigured()) {
    rows = await dbListRotators();
  }
  if (!rows) {
    rows = getRotatorMemoryStore().listRotators();
  }
  if (options?.status) {
    rows = rows.filter((r) => r.status === options.status);
  }
  if (options?.q) {
    const q = sanitizeRotatorSearch(options.q).toLowerCase();
    if (q) {
      rows = rows.filter(
        (r) =>
          r.name.toLowerCase().includes(q) || r.slug.toLowerCase().includes(q),
      );
    }
  }
  return { ok: true, value: rows };
}

export type ActiveRotatorOffer = {
  id: string;
  name: string;
  slug: string;
  campaign_id: string;
};

/** Active rotators and the campaigns they are attached to. */
export async function listActiveRotatorOffers(): Promise<ActiveRotatorOffer[]> {
  if (hasServiceRoleConfigured()) {
    const live = await dbListActiveRotatorOffers();
    if (live) return live;
  }
  const store = getRotatorMemoryStore();
  const offers: ActiveRotatorOffer[] = [];
  for (const rotator of store.listRotators()) {
    if (rotator.status !== 'active') continue;
    for (const link of store.campaigns.get(rotator.id) ?? []) {
      offers.push({
        id: rotator.id,
        name: rotator.name,
        slug: rotator.slug,
        campaign_id: link.campaign_id,
      });
    }
  }
  return offers;
}

export async function getRotator(
  id: string,
): Promise<
  ServiceResult<
    RotatorRecord & {
      destinations: RotatorDestinationRecord[];
      campaign_ids: string[];
    }
  >
> {
  if (!UUID_RE.test(id)) {
    return { ok: false, error: 'Rotator not found.', status: 404 };
  }

  if (hasServiceRoleConfigured()) {
    const rotator = await dbGetRotator(id);
    if (rotator) {
      const destinations = (await dbListDestinations(id)) ?? [];
      const campaign_ids = await dbListCampaignIds(id);
      return { ok: true, value: { ...rotator, destinations, campaign_ids } };
    }
  }

  const store = getRotatorMemoryStore();
  const rotator = store.getRotator(id);
  if (!rotator) {
    return { ok: false, error: 'Rotator not found.', status: 404 };
  }
  const destinations = store.listDestinations(id);
  const campaign_ids = (store.campaigns.get(id) ?? []).map((c) => c.campaign_id);
  return { ok: true, value: { ...rotator, destinations, campaign_ids } };
}

function campaignIdsFromInput(input: unknown): string[] {
  if (!input || typeof input !== 'object' || !Array.isArray((input as { campaign_ids?: unknown }).campaign_ids)) {
    return [];
  }
  return (input as { campaign_ids: unknown[] }).campaign_ids.map((id) => String(id));
}

export async function createRotator(
  input: unknown,
  actorId: string,
): Promise<ServiceResult<RotatorRecord>> {
  if (await anyCampaignHiddenFromActor(campaignIdsFromInput(input))) {
    return { ok: false, error: 'Campaign not found.', status: 404 };
  }
  const store = getRotatorMemoryStore();
  const result = store.createRotator(input);
  if (!result.ok) {
    return { ok: false, error: result.error, status: 400 };
  }

  if (hasServiceRoleConfigured()) {
    const campaignIds = (store.campaigns.get(result.value.id) ?? []).map(
      (c) => c.campaign_id,
    );
    const persisted = await dbInsertRotator(result.value, campaignIds);
    if (!persisted.ok) {
      store.rotators.delete(result.value.id);
      store.campaigns.delete(result.value.id);
      const status = persisted.error.includes('already exists') ? 409 : 500;
      return { ok: false, error: persisted.error, status };
    }
    if (persisted.short_code) {
      result.value.short_code = persisted.short_code;
      store.rotators.set(result.value.id, result.value);
    }
  }

  await writeAudit(actorId, 'rotator.create', result.value.id, auditChangeMetadata(null, {
    name: result.value.name,
    slug: result.value.slug,
    status: result.value.status,
    timezone: result.value.timezone,
    notes: result.value.notes,
  }));
  return { ok: true, value: result.value };
}

export async function updateRotator(
  id: string,
  input: unknown,
  actorId: string,
): Promise<ServiceResult<RotatorRecord>> {
  if (await anyCampaignHiddenFromActor(campaignIdsFromInput(input))) {
    return { ok: false, error: 'Campaign not found.', status: 404 };
  }
  const store = getRotatorMemoryStore();
  // Prefer live row when memory is cold after process restart.
  if (hasServiceRoleConfigured() && !store.getRotator(id)) {
    const live = await dbGetRotator(id);
    if (live) {
      store.rotators.set(id, live);
      const campaignIds = await dbListCampaignIds(id);
      store.campaigns.set(
        id,
        campaignIds.map((campaign_id) => ({
          rotator_id: id,
          campaign_id,
          created_at: live.created_at,
        })),
      );
    }
  }

  const previous = store.getRotator(id);
  const before = previous ? { ...previous } : null;
  const result = store.updateRotator(id, input);
  if (!result.ok) {
    const status = result.error === 'Rotator not found.' ? 404 : 400;
    return { ok: false, error: result.error, status };
  }

  if (hasServiceRoleConfigured()) {
    const campaignIds = (store.campaigns.get(id) ?? []).map((c) => c.campaign_id);
    const persisted = await dbUpdateRotator(result.value, campaignIds);
    if (!persisted.ok) {
      const status = persisted.error.includes('already exists') ? 409 : 500;
      return { ok: false, error: persisted.error, status };
    }
  }

  await writeAudit(actorId, 'rotator.update', id, auditChangeMetadata(before, result.value));
  return { ok: true, value: result.value };
}

export async function setRotatorStatus(
  id: string,
  status: string,
  actorId: string,
): Promise<ServiceResult<RotatorRecord>> {
  if (!['draft', 'active', 'paused', 'archived'].includes(status)) {
    return { ok: false, error: 'status is invalid.', status: 400 };
  }
  const store = getRotatorMemoryStore();
  if (hasServiceRoleConfigured() && !store.getRotator(id)) {
    const live = await dbGetRotator(id);
    if (live) store.rotators.set(id, live);
  }
  const previous = store.getRotator(id);
  const beforeStatus = previous?.status ?? null;
  const result = store.setStatus(id, status as RotatorRecord['status']);
  if (!result.ok) {
    return { ok: false, error: result.error, status: 404 };
  }
  if (hasServiceRoleConfigured()) {
    const campaignIds = (store.campaigns.get(id) ?? []).map((c) => c.campaign_id);
    const persisted = await dbUpdateRotator(result.value, campaignIds);
    if (!persisted.ok) {
      return { ok: false, error: persisted.error, status: 500 };
    }
  }
  await writeAudit(actorId, 'rotator.status', id, auditChangeMetadata(
    { status: beforeStatus },
    { status: result.value.status },
  ));
  return { ok: true, value: result.value };
}

export async function upsertDestination(
  input: unknown,
  actorId: string,
  destinationId?: string,
): Promise<ServiceResult<RotatorDestinationRecord>> {
  const store = getRotatorMemoryStore();
  if (hasServiceRoleConfigured()) {
    const parsedPreview = validateRotatorDestinationWrite(
      destinationId
        ? { ...(input as object), rotator_id: (input as { rotator_id?: string }).rotator_id }
        : input,
    );
    if (parsedPreview.ok && !store.rotators.has(parsedPreview.value.rotator_id)) {
      const live = await dbGetRotator(parsedPreview.value.rotator_id);
      if (live) {
        store.rotators.set(live.id, live);
        const existingDest = (await dbListDestinations(live.id)) ?? [];
        for (const dest of existingDest) {
          store.destinations.set(dest.id, dest);
        }
      }
    }
  }

  const beforeDestination = destinationId ? store.getDestination(destinationId) : null;
  const result = destinationId
    ? store.updateDestination(destinationId, input)
    : store.addDestination(input);
  if (!result.ok) {
    const status =
      result.error.includes('not found') || result.error.includes('does not exist')
        ? 404
        : 400;
    return { ok: false, error: result.error, status };
  }

  if (hasServiceRoleConfigured()) {
    const persisted = await dbUpsertDestination(result.value);
    if (!persisted.ok) {
      return { ok: false, error: persisted.error, status: 500 };
    }
    if (persisted.short_code) {
      result.value.short_code = persisted.short_code;
      store.destinations.set(result.value.id, result.value);
    }
  }

  await writeAudit(
    actorId,
    destinationId ? 'rotator.destination.update' : 'rotator.destination.create',
    result.value.id,
    auditChangeMetadata(
      beforeDestination
        ? {
            label: beforeDestination.label,
            landing_page_id: beforeDestination.landing_page_id,
            weight: beforeDestination.weight,
            daily_cap: beforeDestination.daily_cap,
            status: beforeDestination.status,
            is_fallback: beforeDestination.is_fallback,
            destination_url: beforeDestination.destination_url,
            sort_order: beforeDestination.sort_order,
          }
        : null,
      {
        label: result.value.label,
        landing_page_id: result.value.landing_page_id,
        weight: result.value.weight,
        daily_cap: result.value.daily_cap,
        status: result.value.status,
        is_fallback: result.value.is_fallback,
        destination_url: result.value.destination_url,
        sort_order: result.value.sort_order,
      },
    ),
  );
  return { ok: true, value: result.value };
}

/**
 * Update an existing destination. Reloads the rotator and its destinations from the
 * database first, so a cold or stale in-memory copy can't fail with "Destination not
 * found." or write an old current_weight back. Then defers to upsertDestination.
 */
export async function updateDestination(
  destinationId: string,
  input: unknown,
  actorId: string,
): Promise<ServiceResult<RotatorDestinationRecord>> {
  if (hasServiceRoleConfigured() && input && typeof input === 'object') {
    const rotatorId = String((input as { rotator_id?: unknown }).rotator_id ?? '');
    if (UUID_RE.test(rotatorId)) {
      const live = await dbGetRotator(rotatorId);
      if (live) {
        const store = getRotatorMemoryStore();
        store.rotators.set(live.id, live);
        for (const dest of (await dbListDestinations(live.id)) ?? []) {
          store.destinations.set(dest.id, dest);
        }
      }
    }
  }
  return upsertDestination(input, actorId, destinationId);
}

export async function setDestinationParams(
  destinationId: string,
  mappings: unknown,
  actorId: string,
): Promise<ServiceResult<{ param_key: string; macro_template: string }[]>> {
  if (!Array.isArray(mappings)) {
    return { ok: false, error: 'mappings must be an array.', status: 400 };
  }
  const normalized: { param_key: string; macro_template: string }[] = [];
  for (const item of mappings) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'each mapping must be an object.', status: 400 };
    }
    const row = item as Record<string, unknown>;
    const param_key = String(row.param_key ?? '').trim();
    const macro_template = String(row.macro_template ?? '');
    if (!param_key) {
      return { ok: false, error: 'param_key is required.', status: 400 };
    }
    const validated = validateRotatorMacroTemplate(macro_template);
    if (!validated.ok) {
      return { ok: false, error: validated.error, status: 400 };
    }
    normalized.push({ param_key, macro_template });
  }

  const store = getRotatorMemoryStore();
  if (hasServiceRoleConfigured() && !store.destinations.has(destinationId)) {
    // Warm destination from DB so memory setDestinationParams succeeds.
    const rotators = (await dbListRotators()) ?? [];
    for (const rotator of rotators) {
      const destinations = (await dbListDestinations(rotator.id)) ?? [];
      for (const dest of destinations) {
        store.destinations.set(dest.id, dest);
      }
    }
  }

  const previousParams = store.listDestinationParams(destinationId).map((row) => `${row.param_key}=${row.macro_template}`).join(', ');
  const result = store.setDestinationParams(destinationId, normalized);
  if (!result.ok) {
    return { ok: false, error: result.error, status: 404 };
  }

  if (hasServiceRoleConfigured()) {
    const persisted = await dbReplaceDestinationParams(destinationId, result.value);
    if (!persisted.ok) {
      return { ok: false, error: persisted.error, status: 500 };
    }
  }

  await writeAudit(actorId, 'rotator.destination.params', destinationId, auditChangeMetadata(
    { mappings: previousParams },
    { mappings: normalized.map((row) => `${row.param_key}=${row.macro_template}`).join(', ') },
  ));
  return { ok: true, value: normalized };
}

export async function getRotatorAnalytics(
  id: string,
  businessDate?: string,
): Promise<ServiceResult<RotatorAnalyticsSummary>> {
  if (!UUID_RE.test(id)) {
    return { ok: false, error: 'Rotator not found.', status: 404 };
  }

  if (hasServiceRoleConfigured()) {
    const rotator = await dbGetRotator(id);
    if (rotator) {
      const date =
        businessDate ||
        businessDateForTimezone(new Date().toISOString(), rotator.timezone);
      const summary = await dbRotatorAnalytics(id, date);
      if (summary) return { ok: true, value: summary };
    }
  }

  const store = getRotatorMemoryStore();
  const rotator = store.getRotator(id);
  if (!rotator) {
    return { ok: false, error: 'Rotator not found.', status: 404 };
  }
  const date =
    businessDate ||
    businessDateForTimezone(new Date().toISOString(), rotator.timezone);
  const summary = store.analytics(id, date);
  if (!summary) {
    return { ok: false, error: 'Analytics unavailable.', status: 500 };
  }
  return { ok: true, value: summary };
}

/** UUID stays a UUID. A 9-digit code becomes the row id when the database is available. */
async function canonicalPublicId(
  table: 'affiliate_companies' | 'campaigns',
  value: string | null,
): Promise<string | null> {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (UUID_RE.test(raw)) return raw.toLowerCase();
  if (!isShortCode(raw)) return null;
  if (!hasServiceRoleConfigured()) return raw;
  return resolvePublicEntityId(table, raw);
}

export async function resolvePublicRedirect(input: {
  slug: string;
  searchParams: URLSearchParams;
  userAgent?: string | null;
  requestHost?: string | null;
}): Promise<
  | { ok: true; redirect_url: string; click_id: string; status: 302 }
  | { ok: false; error: string; status: number }
> {
  const rawAffiliate = input.searchParams.get('affiliate_id');
  const rawCampaign = input.searchParams.get('campaign_id');
  const affiliate_id = await canonicalPublicId('affiliate_companies', rawAffiliate);
  const campaign_id = await canonicalPublicId('campaigns', rawCampaign);
  const redirectInput = {
    slug: input.slug,
    affiliate_id,
    campaign_id,
    affiliate_code: isShortCode(rawAffiliate) ? rawAffiliate : null,
    campaign_code: isShortCode(rawCampaign) ? rawCampaign : null,
    subid: input.searchParams.get('subid') ?? input.searchParams.get('sub1'),
    subid1: input.searchParams.get('subid1') ?? input.searchParams.get('sub2'),
    subid2: input.searchParams.get('subid2') ?? input.searchParams.get('sub3'),
    subid3: input.searchParams.get('subid3') ?? input.searchParams.get('sub4'),
    source: input.searchParams.get('source'),
    user_agent: input.userAgent,
  };
  const gate = await gatePublicClick({
    requestHost: input.requestHost ?? null,
    campaignId: redirectInput.campaign_id,
    affiliateId: redirectInput.affiliate_id,
  });
  if (!gate.ok) return gate;

  const attributed = {
    ...redirectInput,
    tracking_domain_id: gate.tracking_domain_id,
    tracking_hostname: gate.hostname,
  };

  const result = hasServiceRoleConfigured()
    ? await dbResolveRedirect(attributed)
    : getRotatorMemoryStore().resolveRedirect(attributed);

  if (!result.ok) {
    const status = result.error === 'rotator_inactive' ? 409 : 503;
    return { ok: false, error: result.detail, status };
  }
  if (!result.redirect_url || !result.click) {
    return { ok: false, error: 'Redirect unavailable.', status: 503 };
  }

  try {
    const url = new URL(result.redirect_url);
    if (url.protocol !== 'https:') {
      return { ok: false, error: 'Unsafe redirect blocked.', status: 400 };
    }
  } catch {
    return { ok: false, error: 'Unsafe redirect blocked.', status: 400 };
  }

  return {
    ok: true,
    redirect_url: result.redirect_url,
    click_id: result.click.click_id,
    status: 302,
  };
}

/** Exported for tests. */
export function validateDestinationPayload(input: unknown) {
  return validateRotatorDestinationWrite(input);
}
