import {
  businessDateForTimezone,
  getRotatorMemoryStore,
  sanitizeRotatorSearch,
  type RotatorAnalyticsSummary,
  type RotatorDestinationRecord,
  type RotatorRecord,
  validateRotatorDestinationWrite,
  validateRotatorMacroTemplate,
  validateRotatorWrite,
} from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';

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
  const store = getRotatorMemoryStore();
  let rows = store.listRotators();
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

export async function getRotator(
  id: string,
): Promise<ServiceResult<RotatorRecord & { destinations: RotatorDestinationRecord[]; campaign_ids: string[] }>> {
  if (!UUID_RE.test(id)) {
    return { ok: false, error: 'Rotator not found.', status: 404 };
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

export async function createRotator(
  input: unknown,
  actorId: string,
): Promise<ServiceResult<RotatorRecord>> {
  const store = getRotatorMemoryStore();
  const result = store.createRotator(input);
  if (!result.ok) {
    return { ok: false, error: result.error, status: 400 };
  }
  await writeAudit(actorId, 'rotator.create', result.value.id, {
    slug: result.value.slug,
    status: result.value.status,
  });
  return { ok: true, value: result.value };
}

export async function updateRotator(
  id: string,
  input: unknown,
  actorId: string,
): Promise<ServiceResult<RotatorRecord>> {
  const store = getRotatorMemoryStore();
  const result = store.updateRotator(id, input);
  if (!result.ok) {
    const status = result.error === 'Rotator not found.' ? 404 : 400;
    return { ok: false, error: result.error, status };
  }
  await writeAudit(actorId, 'rotator.update', id, {
    slug: result.value.slug,
    status: result.value.status,
  });
  return { ok: true, value: result.value };
}

export async function setRotatorStatus(
  id: string,
  status: string,
  actorId: string,
): Promise<ServiceResult<RotatorRecord>> {
  const parsed = validateRotatorWrite({
    name: 'x',
    slug: 'x',
    status,
    timezone: 'UTC',
  });
  // Reuse status enum via a lightweight check:
  if (!['draft', 'active', 'paused', 'archived'].includes(status)) {
    return { ok: false, error: 'status is invalid.', status: 400 };
  }
  void parsed;
  const store = getRotatorMemoryStore();
  const result = store.setStatus(
    id,
    status as RotatorRecord['status'],
  );
  if (!result.ok) {
    return { ok: false, error: result.error, status: 404 };
  }
  await writeAudit(actorId, 'rotator.status', id, { status });
  return { ok: true, value: result.value };
}

export async function upsertDestination(
  input: unknown,
  actorId: string,
  destinationId?: string,
): Promise<ServiceResult<RotatorDestinationRecord>> {
  const store = getRotatorMemoryStore();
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
  await writeAudit(
    actorId,
    destinationId ? 'rotator.destination.update' : 'rotator.destination.create',
    result.value.id,
    {
      rotator_id: result.value.rotator_id,
      weight: result.value.weight,
      daily_cap: result.value.daily_cap,
      is_fallback: result.value.is_fallback,
    },
  );
  return { ok: true, value: result.value };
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
  const result = store.setDestinationParams(destinationId, normalized);
  if (!result.ok) {
    return { ok: false, error: result.error, status: 404 };
  }
  await writeAudit(actorId, 'rotator.destination.params', destinationId, {
    count: normalized.length,
  });
  return { ok: true, value: normalized };
}

export async function getRotatorAnalytics(
  id: string,
  businessDate?: string,
): Promise<ServiceResult<RotatorAnalyticsSummary>> {
  if (!UUID_RE.test(id)) {
    return { ok: false, error: 'Rotator not found.', status: 404 };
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

export async function resolvePublicRedirect(input: {
  slug: string;
  searchParams: URLSearchParams;
  userAgent?: string | null;
}): Promise<
  | { ok: true; redirect_url: string; click_id: string; status: 302 }
  | { ok: false; error: string; status: number }
> {
  const store = getRotatorMemoryStore();
  const result = store.resolveRedirect({
    slug: input.slug,
    affiliate_id: input.searchParams.get('affiliate_id'),
    campaign_id: input.searchParams.get('campaign_id'),
    subid: input.searchParams.get('subid') ?? input.searchParams.get('sub1'),
    subid1: input.searchParams.get('subid1') ?? input.searchParams.get('sub2'),
    subid2: input.searchParams.get('subid2') ?? input.searchParams.get('sub3'),
    subid3: input.searchParams.get('subid3') ?? input.searchParams.get('sub4'),
    source: input.searchParams.get('source'),
    user_agent: input.userAgent,
  });

  if (!result.ok) {
    const status = result.error === 'rotator_inactive' ? 409 : 503;
    return { ok: false, error: result.detail, status };
  }
  if (!result.redirect_url || !result.click) {
    return { ok: false, error: 'Redirect unavailable.', status: 503 };
  }

  // Open-redirect guard: only https destinations leave the platform.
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
