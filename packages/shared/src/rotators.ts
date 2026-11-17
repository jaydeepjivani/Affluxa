/** M04.1 — Rotator data model types and admin write validation. */

export const ROTATOR_STATUSES = ['draft', 'active', 'paused', 'archived'] as const;
export type RotatorStatus = (typeof ROTATOR_STATUSES)[number];

export const ROTATOR_DESTINATION_STATUSES = ['active', 'paused'] as const;
export type RotatorDestinationStatus = (typeof ROTATOR_DESTINATION_STATUSES)[number];

export type RotatorRecord = {
  id: string;
  name: string;
  slug: string;
  status: RotatorStatus;
  timezone: string;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type RotatorDestinationRecord = {
  id: string;
  rotator_id: string;
  landing_page_id: string;
  label: string;
  weight: number;
  daily_cap: number | null;
  status: RotatorDestinationStatus;
  is_fallback: boolean;
  current_weight: number;
  sort_order: number;
  destination_url: string;
  created_at: string;
  updated_at: string;
};

export type RotatorDestinationParamRecord = {
  id: string;
  destination_id: string;
  param_key: string;
  macro_template: string;
  sort_order: number;
};

export type RotatorCampaignAssignment = {
  rotator_id: string;
  campaign_id: string;
  created_at: string;
};

export type RotatorWriteInput = {
  name: string;
  slug: string;
  status: RotatorStatus;
  timezone: string;
  notes: string;
  campaign_ids: string[];
};

export type RotatorDestinationWriteInput = {
  rotator_id: string;
  landing_page_id: string;
  label: string;
  weight: number;
  daily_cap: number | null;
  status: RotatorDestinationStatus;
  is_fallback: boolean;
  sort_order: number;
  destination_url: string;
};

export type RotatorValidation =
  | { ok: true; value: RotatorWriteInput }
  | { ok: false; error: string };

export type RotatorDestinationValidation =
  | { ok: true; value: RotatorDestinationWriteInput }
  | { ok: false; error: string };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** IANA-like timezone token: Region/City or UTC / Etc/GMT offsets. */
const TIMEZONE_RE = /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+$|^UTC$/;

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function normalizeRotatorSlug(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function sanitizeRotatorSearch(value: string): string {
  return value.replace(/[%_,.()]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function isValidRotatorTimezone(tz: string): boolean {
  if (!TIMEZONE_RE.test(tz) && tz !== 'UTC') return false;
  try {
    // Throws RangeError for unknown IANA zones in modern engines.
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Business date (YYYY-MM-DD) in the rotator timezone. */
export function businessDateForTimezone(
  isoTimestamp: string,
  timezone: string,
): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid timestamp for business date.');
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  if (!year || !month || !day) {
    throw new Error('Failed to resolve business date.');
  }
  return `${year}-${month}-${day}`;
}

export function validateRotatorWrite(input: unknown): RotatorValidation {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Rotator payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const name = String(data.name ?? '').trim();
  if (!name) return { ok: false, error: 'name is required.' };
  if (name.length > 200) return { ok: false, error: 'name must be at most 200 characters.' };

  const slug = normalizeRotatorSlug(data.slug ?? name);
  if (!slug) return { ok: false, error: 'slug is required.' };
  if (slug.length > 80) return { ok: false, error: 'slug must be at most 80 characters.' };
  if (!SLUG_RE.test(slug)) {
    return {
      ok: false,
      error: 'slug must be lowercase alphanumeric with optional hyphens.',
    };
  }

  const status = String(data.status ?? 'draft');
  if (!(ROTATOR_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, error: 'status is invalid.' };
  }

  const timezone = String(data.timezone ?? 'UTC').trim() || 'UTC';
  if (!isValidRotatorTimezone(timezone)) {
    return { ok: false, error: 'timezone must be a valid IANA timezone.' };
  }

  const notes = String(data.notes ?? '');
  if (notes.length > 5000) {
    return { ok: false, error: 'notes must be at most 5000 characters.' };
  }

  let campaign_ids: string[] = [];
  if (data.campaign_ids != null) {
    if (!Array.isArray(data.campaign_ids)) {
      return { ok: false, error: 'campaign_ids must be an array.' };
    }
    for (const id of data.campaign_ids) {
      const campaignId = String(id).trim();
      if (!isUuid(campaignId)) {
        return { ok: false, error: 'each campaign_id must be a valid UUID.' };
      }
      if (!campaign_ids.includes(campaignId)) campaign_ids.push(campaignId);
    }
  }

  return {
    ok: true,
    value: {
      name,
      slug,
      status: status as RotatorStatus,
      timezone,
      notes,
      campaign_ids,
    },
  };
}

export function validateRotatorDestinationWrite(
  input: unknown,
): RotatorDestinationValidation {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Destination payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const rotator_id = String(data.rotator_id ?? '').trim();
  if (!isUuid(rotator_id)) {
    return { ok: false, error: 'rotator_id must be a valid UUID.' };
  }
  const landing_page_id = String(data.landing_page_id ?? '').trim();
  if (!isUuid(landing_page_id)) {
    return { ok: false, error: 'landing_page_id must be a valid UUID.' };
  }

  const label = String(data.label ?? '').trim();
  if (!label) return { ok: false, error: 'label is required.' };
  if (label.length > 200) {
    return { ok: false, error: 'label must be at most 200 characters.' };
  }

  const weightRaw = data.weight;
  const weight =
    typeof weightRaw === 'number' ? weightRaw : Number(String(weightRaw ?? ''));
  if (!Number.isInteger(weight) || weight < 1 || weight > 10000) {
    return { ok: false, error: 'weight must be an integer between 1 and 10000.' };
  }

  let daily_cap: number | null = null;
  if (data.daily_cap != null && data.daily_cap !== '') {
    const cap =
      typeof data.daily_cap === 'number'
        ? data.daily_cap
        : Number(String(data.daily_cap));
    if (!Number.isInteger(cap) || cap < 0 || cap > 10_000_000) {
      return {
        ok: false,
        error: 'daily_cap must be a non-negative integer or null.',
      };
    }
    daily_cap = cap;
  }

  const status = String(data.status ?? 'active');
  if (!(ROTATOR_DESTINATION_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, error: 'status is invalid.' };
  }

  const is_fallback = Boolean(data.is_fallback);
  const sort_order_raw = data.sort_order ?? 0;
  const sort_order =
    typeof sort_order_raw === 'number'
      ? sort_order_raw
      : Number(String(sort_order_raw));
  if (!Number.isInteger(sort_order) || sort_order < 0 || sort_order > 100000) {
    return { ok: false, error: 'sort_order must be a non-negative integer.' };
  }

  const destination_url = String(data.destination_url ?? '').trim();
  if (!destination_url) {
    return { ok: false, error: 'destination_url is required.' };
  }
  if (destination_url.length > 2048) {
    return { ok: false, error: 'destination_url must be at most 2048 characters.' };
  }
  try {
    const url = new URL(destination_url);
    if (url.protocol !== 'https:') {
      return { ok: false, error: 'destination_url must use https.' };
    }
  } catch {
    return { ok: false, error: 'destination_url must be a valid absolute URL.' };
  }

  if (is_fallback && daily_cap != null) {
    return {
      ok: false,
      error: 'fallback destinations must not carry a regular daily_cap.',
    };
  }

  return {
    ok: true,
    value: {
      rotator_id,
      landing_page_id,
      label,
      weight,
      daily_cap,
      status: status as RotatorDestinationStatus,
      is_fallback,
      sort_order,
      destination_url,
    },
  };
}

/** Ensure at most one fallback destination among a set. */
export function assertSingleFallback(
  destinations: Array<{ id?: string; is_fallback: boolean }>,
  next?: { id?: string; is_fallback: boolean },
): { ok: true } | { ok: false; error: string } {
  const active = destinations.filter((d) => d.is_fallback);
  if (next?.is_fallback) {
    const others = active.filter((d) => d.id !== next.id);
    if (others.length > 0) {
      return { ok: false, error: 'only one fallback destination is allowed.' };
    }
  } else if (active.length > 1) {
    return { ok: false, error: 'only one fallback destination is allowed.' };
  }
  return { ok: true };
}
