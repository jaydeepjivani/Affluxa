import {
  isLeadEventType,
  isLeadStatus,
  type LeadEventType,
  type LeadStatus,
  type LeadTracking,
} from './lead-projection';

export type CanonicalLeadSnapshot = {
  external_lead_id: string;
  campaign_id: string | null;
  affiliate_id: string | null;
  status: LeadStatus;
  region: string | null;
  country: string | null;
  payout: number | null;
  currency: string | null;
  filter_reason: string | null;
  created_at: string | null;
  accepted_at: string | null;
  sold_at: string | null;
  tracking: LeadTracking;
  fields: Record<string, unknown>;
  metadata: Record<string, unknown>;
};

export type LeadSyncPayload = {
  event_id: string;
  event_type: LeadEventType;
  occurred_at: string;
  lead: CanonicalLeadSnapshot;
};

export type LeadPatchPayload = {
  event_id: string;
  occurred_at: string;
  lead: Partial<CanonicalLeadSnapshot> & { external_lead_id?: never };
};

export type LeadLifecycleEventPayload = {
  event_id: string;
  event_type: LeadEventType;
  occurred_at: string;
  external_lead_id: string;
  status?: LeadStatus;
  payout?: number | null;
  currency?: string | null;
  filter_reason?: string | null;
  tracking?: LeadTracking;
  metadata?: Record<string, unknown>;
};

export type PayloadValidation<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; fields?: string[] };

const MAX_BODY_FIELDS = 200;
const MAX_FIELD_KEY_LEN = 64;
const MAX_STRING = 4000;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseIso(value: unknown, field: string): string | null | PayloadValidation<never> {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') {
    return { ok: false, error: `${field} must be an ISO-8601 string.`, fields: [field] };
  }
  if (!Number.isFinite(Date.parse(value))) {
    return { ok: false, error: `${field} must be a valid timestamp.`, fields: [field] };
  }
  return value;
}

function parseMoney(value: unknown, field: string): number | null | PayloadValidation<never> {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) {
    return { ok: false, error: `${field} must be a non-negative number.`, fields: [field] };
  }
  return Math.round(n * 100) / 100;
}

function parseTracking(value: unknown): LeadTracking {
  if (!isPlainObject(value)) return {};
  const out: LeadTracking = {};
  for (const key of [
    'click_id',
    'rotator_id',
    'destination_id',
    'landing_page_id',
    'subid',
    'subid1',
    'subid2',
    'subid3',
  ] as const) {
    if (value[key] != null && String(value[key]).trim() !== '') {
      out[key] = String(value[key]).trim().slice(0, 256);
    }
  }
  return out;
}

function parseFields(
  value: unknown,
): { ok: true; value: Record<string, unknown> } | PayloadValidation<never> {
  if (value == null) return { ok: true, value: {} };
  if (!isPlainObject(value)) {
    return { ok: false, error: 'fields must be an object.', fields: ['fields'] };
  }
  const keys = Object.keys(value);
  if (keys.length > MAX_BODY_FIELDS) {
    return { ok: false, error: 'fields exceeds maximum key count.', fields: ['fields'] };
  }
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (key.length > MAX_FIELD_KEY_LEN || !/^[A-Za-z0-9_.-]+$/.test(key)) {
      return { ok: false, error: `Invalid fields key: ${key}`, fields: ['fields'] };
    }
    const v = value[key];
    if (typeof v === 'string' && v.length > MAX_STRING) {
      return { ok: false, error: `fields.${key} exceeds max length.`, fields: [`fields.${key}`] };
    }
    if (v !== null && typeof v === 'object') {
      return { ok: false, error: `fields.${key} must be a scalar.`, fields: [`fields.${key}`] };
    }
    out[key] = v;
  }
  return { ok: true, value: out };
}

function parseLeadSnapshot(
  raw: unknown,
  requireExternalId: boolean,
): PayloadValidation<CanonicalLeadSnapshot> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'lead must be an object.', fields: ['lead'] };
  }
  const external_lead_id = String(raw.external_lead_id ?? '').trim();
  if (requireExternalId && !external_lead_id) {
    return {
      ok: false,
      error: 'lead.external_lead_id is required.',
      fields: ['lead.external_lead_id'],
    };
  }

  const statusRaw = raw.status ?? 'created';
  if (!isLeadStatus(statusRaw)) {
    return { ok: false, error: 'lead.status is invalid.', fields: ['lead.status'] };
  }

  const created_at = parseIso(raw.created_at, 'lead.created_at');
  if (created_at && typeof created_at === 'object' && 'ok' in created_at) return created_at;
  const accepted_at = parseIso(raw.accepted_at, 'lead.accepted_at');
  if (accepted_at && typeof accepted_at === 'object' && 'ok' in accepted_at) return accepted_at;
  const sold_at = parseIso(raw.sold_at, 'lead.sold_at');
  if (sold_at && typeof sold_at === 'object' && 'ok' in sold_at) return sold_at;

  const payout = parseMoney(raw.payout, 'lead.payout');
  if (payout && typeof payout === 'object' && 'ok' in payout) return payout;

  const fieldsParsed = parseFields(raw.fields);
  if (!fieldsParsed.ok) {
    return fieldsParsed;
  }
  const fields = fieldsParsed.value;

  let currency: string | null = null;
  if (raw.currency != null && String(raw.currency).trim() !== '') {
    currency = String(raw.currency).trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) {
      return { ok: false, error: 'lead.currency must be a 3-letter code.', fields: ['lead.currency'] };
    }
  }

  const metadata = isPlainObject(raw.metadata) ? raw.metadata : {};

  return {
    ok: true,
    value: {
      external_lead_id,
      campaign_id:
        raw.campaign_id == null || String(raw.campaign_id).trim() === ''
          ? null
          : String(raw.campaign_id).trim(),
      affiliate_id:
        raw.affiliate_id == null || String(raw.affiliate_id).trim() === ''
          ? null
          : String(raw.affiliate_id).trim(),
      status: statusRaw,
      region: raw.region == null ? null : String(raw.region).trim().slice(0, 128),
      country: raw.country == null ? null : String(raw.country).trim().slice(0, 8),
      payout: payout as number | null,
      currency,
      filter_reason:
        raw.filter_reason == null ? null : String(raw.filter_reason).trim().slice(0, 512),
      created_at: created_at as string | null,
      accepted_at: accepted_at as string | null,
      sold_at: sold_at as string | null,
      tracking: parseTracking(raw.tracking),
      fields,
      metadata,
    },
  };
}

export function validateLeadSyncPayload(input: unknown): PayloadValidation<LeadSyncPayload> {
  if (!isPlainObject(input)) {
    return { ok: false, error: 'Payload must be an object.' };
  }
  const event_id = String(input.event_id ?? '').trim();
  if (!event_id) {
    return { ok: false, error: 'event_id is required.', fields: ['event_id'] };
  }
  if (!isLeadEventType(input.event_type)) {
    return { ok: false, error: 'event_type is invalid.', fields: ['event_type'] };
  }
  const occurred = parseIso(input.occurred_at, 'occurred_at');
  if (!occurred || typeof occurred === 'object') {
    return {
      ok: false,
      error: 'occurred_at is required and must be ISO-8601.',
      fields: ['occurred_at'],
    };
  }
  const lead = parseLeadSnapshot(input.lead, true);
  if (!lead.ok) return lead;
  return {
    ok: true,
    value: {
      event_id,
      event_type: input.event_type,
      occurred_at: occurred,
      lead: lead.value,
    },
  };
}

export function validateLeadPatchPayload(input: unknown): PayloadValidation<LeadPatchPayload> {
  if (!isPlainObject(input)) {
    return { ok: false, error: 'Payload must be an object.' };
  }
  const event_id = String(input.event_id ?? '').trim();
  if (!event_id) {
    return { ok: false, error: 'event_id is required.', fields: ['event_id'] };
  }
  const occurred = parseIso(input.occurred_at, 'occurred_at');
  if (!occurred || typeof occurred === 'object') {
    return {
      ok: false,
      error: 'occurred_at is required and must be ISO-8601.',
      fields: ['occurred_at'],
    };
  }
  if (!isPlainObject(input.lead)) {
    return { ok: false, error: 'lead must be an object.', fields: ['lead'] };
  }
  if ('external_lead_id' in input.lead) {
    return {
      ok: false,
      error: 'lead.external_lead_id cannot be patched; use path parameter.',
      fields: ['lead.external_lead_id'],
    };
  }
  const lead = parseLeadSnapshot(
    { ...input.lead, external_lead_id: 'patch-placeholder', status: input.lead.status ?? 'created' },
    true,
  );
  if (!lead.ok) return lead;
  const { external_lead_id: _ignored, ...rest } = lead.value;
  return {
    ok: true,
    value: {
      event_id,
      occurred_at: occurred,
      lead: rest,
    },
  };
}

export function validateLeadLifecycleEventPayload(
  input: unknown,
): PayloadValidation<LeadLifecycleEventPayload> {
  if (!isPlainObject(input)) {
    return { ok: false, error: 'Payload must be an object.' };
  }
  const event_id = String(input.event_id ?? '').trim();
  if (!event_id) {
    return { ok: false, error: 'event_id is required.', fields: ['event_id'] };
  }
  if (!isLeadEventType(input.event_type)) {
    return { ok: false, error: 'event_type is invalid.', fields: ['event_type'] };
  }
  const occurred = parseIso(input.occurred_at, 'occurred_at');
  if (!occurred || typeof occurred === 'object') {
    return {
      ok: false,
      error: 'occurred_at is required and must be ISO-8601.',
      fields: ['occurred_at'],
    };
  }
  const external_lead_id = String(input.external_lead_id ?? '').trim();
  if (!external_lead_id) {
    return {
      ok: false,
      error: 'external_lead_id is required.',
      fields: ['external_lead_id'],
    };
  }
  let status: LeadStatus | undefined;
  if (input.status != null) {
    if (!isLeadStatus(input.status)) {
      return { ok: false, error: 'status is invalid.', fields: ['status'] };
    }
    status = input.status;
  }
  const payout = parseMoney(input.payout, 'payout');
  if (payout && typeof payout === 'object' && 'ok' in payout) return payout;

  let currency: string | null | undefined;
  if (input.currency != null && String(input.currency).trim() !== '') {
    currency = String(input.currency).trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) {
      return { ok: false, error: 'currency must be a 3-letter code.', fields: ['currency'] };
    }
  }

  return {
    ok: true,
    value: {
      event_id,
      event_type: input.event_type,
      occurred_at: occurred,
      external_lead_id,
      status,
      payout: payout as number | null | undefined,
      currency,
      filter_reason:
        input.filter_reason == null
          ? undefined
          : String(input.filter_reason).trim().slice(0, 512),
      tracking: parseTracking(input.tracking),
      metadata: isPlainObject(input.metadata) ? input.metadata : undefined,
    },
  };
}

/** Soft body size guard (bytes) for integration routes. */
export const INTEGRATION_MAX_BODY_BYTES = 256 * 1024;
