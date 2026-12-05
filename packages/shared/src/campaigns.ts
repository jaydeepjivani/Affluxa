import { isHostBrandHostname, type HostBrandHostname } from './host-brands';
import { normalizeHost } from './tracking-host-gate';

export const CAMPAIGN_STATUSES = ['draft', 'active', 'paused', 'archived'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const PAYOUT_MODELS = ['CPL', 'CPA', 'RevShare', 'fixed'] as const;
export type PayoutModel = (typeof PAYOUT_MODELS)[number];

export type CampaignRecord = {
  id: string;
  name: string;
  vertical: string | null;
  category: string | null;
  status: CampaignStatus;
  payout_amount: number | null;
  payout_currency: string;
  payout_model: PayoutModel;
  daily_cap: number | null;
  total_cap: number | null;
  allowed_regions: string[];
  external_campaign_id: string | null;
  availability_notes: string;
  starts_at: string | null;
  ends_at: string | null;
  tracking_domain_id: string | null;
  /** Company host this campaign is offered on. Null until an admin sets one. */
  hostname: HostBrandHostname | null;
  /** 9-digit public code used in tracking links. */
  short_code?: string | null;
  created_at: string;
  updated_at: string;
};

export type CampaignWriteInput = {
  name: string;
  vertical: string | null;
  category: string | null;
  status: CampaignStatus;
  payout_amount: number | null;
  payout_currency: string;
  payout_model: PayoutModel;
  daily_cap: number | null;
  total_cap: number | null;
  allowed_regions: string[];
  external_campaign_id: string | null;
  availability_notes: string;
  starts_at: string | null;
  ends_at: string | null;
  tracking_domain_id: string | null;
  hostname: HostBrandHostname;
};

export type CampaignValidation =
  | { ok: true; value: CampaignWriteInput }
  | { ok: false; error: string };

function normalizeOptionalText(value: unknown): string | null {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseOptionalNumber(value: unknown, field: string): { ok: true; value: number | null } | { ok: false; error: string } {
  if (value == null || value === '') return { ok: true, value: null };
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    return { ok: false, error: `${field} must be a number.` };
  }
  if (num < 0) {
    return { ok: false, error: `${field} must be >= 0.` };
  }
  return { ok: true, value: num };
}

function parseOptionalInt(value: unknown, field: string): { ok: true; value: number | null } | { ok: false; error: string } {
  const parsed = parseOptionalNumber(value, field);
  if (!parsed.ok) return parsed;
  if (parsed.value == null) return parsed;
  if (!Number.isInteger(parsed.value)) {
    return { ok: false, error: `${field} must be an integer.` };
  }
  return parsed;
}

function parseRegions(value: unknown): { ok: true; value: string[] } | { ok: false; error: string } {
  if (value == null || value === '') return { ok: true, value: [] };
  let raw: unknown[] = [];
  if (typeof value === 'string') {
    raw = value
      .split(/[\s,]+/)
      .map((part) => part.trim())
      .filter(Boolean);
  } else if (Array.isArray(value)) {
    raw = value;
  } else {
    return { ok: false, error: 'allowed_regions must be an array or comma-separated list.' };
  }

  const regions: string[] = [];
  for (const item of raw) {
    const code = String(item).trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) {
      return { ok: false, error: 'allowed_regions must be ISO-3166 alpha-2 codes.' };
    }
    if (!regions.includes(code)) regions.push(code);
  }
  return { ok: true, value: regions };
}

function parseOptionalIsoDate(value: unknown, field: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const text = normalizeOptionalText(value);
  if (!text) return { ok: true, value: null };
  const ms = Date.parse(text);
  if (Number.isNaN(ms)) {
    return { ok: false, error: `${field} must be a valid ISO datetime.` };
  }
  return { ok: true, value: new Date(ms).toISOString() };
}

/** Sanitize free-text search before PostgREST `or`/`ilike` filters. */
export function sanitizeCampaignSearch(value: string): string {
  return value.replace(/[%_,.()]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function validateCampaignWrite(input: unknown): CampaignValidation {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Campaign payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const name = String(data.name ?? '').trim();
  if (!name) return { ok: false, error: 'name is required.' };
  if (name.length > 200) return { ok: false, error: 'name must be at most 200 characters.' };

  const status = String(data.status ?? 'draft');
  if (!(CAMPAIGN_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, error: 'status is invalid.' };
  }

  const payout_model = String(data.payout_model ?? 'CPL');
  if (!(PAYOUT_MODELS as readonly string[]).includes(payout_model)) {
    return { ok: false, error: 'payout_model is invalid.' };
  }

  const payout_currency = String(data.payout_currency ?? 'USD').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(payout_currency)) {
    return { ok: false, error: 'payout_currency must be a 3-letter code.' };
  }

  const payout_amount = parseOptionalNumber(data.payout_amount, 'payout_amount');
  if (!payout_amount.ok) return payout_amount;
  const daily_cap = parseOptionalInt(data.daily_cap, 'daily_cap');
  if (!daily_cap.ok) return daily_cap;
  const total_cap = parseOptionalInt(data.total_cap, 'total_cap');
  if (!total_cap.ok) return total_cap;
  if (
    daily_cap.value != null &&
    total_cap.value != null &&
    daily_cap.value > total_cap.value
  ) {
    return { ok: false, error: 'daily_cap cannot exceed total_cap.' };
  }

  const regions = parseRegions(data.allowed_regions);
  if (!regions.ok) return regions;

  const starts_at = parseOptionalIsoDate(data.starts_at, 'starts_at');
  if (!starts_at.ok) return starts_at;
  const ends_at = parseOptionalIsoDate(data.ends_at, 'ends_at');
  if (!ends_at.ok) return ends_at;
  if (starts_at.value && ends_at.value && ends_at.value < starts_at.value) {
    return { ok: false, error: 'ends_at must be on or after starts_at.' };
  }

  const availability_notes = String(data.availability_notes ?? '');
  if (availability_notes.length > 5000) {
    return { ok: false, error: 'availability_notes must be at most 5000 characters.' };
  }

  const trackingRaw = normalizeOptionalText(data.tracking_domain_id);
  if (trackingRaw && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(trackingRaw)) {
    return { ok: false, error: 'tracking_domain_id must be a valid UUID.' };
  }

  const hostname = normalizeHost(normalizeOptionalText(data.hostname) ?? '');
  if (!hostname) return { ok: false, error: 'hostname is required.' };
  if (!isHostBrandHostname(hostname)) {
    return { ok: false, error: 'hostname must be a company host.' };
  }

  return {
    ok: true,
    value: {
      name,
      vertical: normalizeOptionalText(data.vertical),
      category: normalizeOptionalText(data.category),
      status: status as CampaignStatus,
      payout_amount: payout_amount.value,
      payout_currency,
      payout_model: payout_model as PayoutModel,
      daily_cap: daily_cap.value,
      total_cap: total_cap.value,
      allowed_regions: regions.value,
      external_campaign_id: normalizeOptionalText(data.external_campaign_id),
      availability_notes,
      starts_at: starts_at.value,
      ends_at: ends_at.value,
      tracking_domain_id: trackingRaw,
      hostname,
    },
  };
}

export function canTransitionCampaignStatus(
  from: CampaignStatus,
  to: CampaignStatus,
): boolean {
  if (from === to) return true;
  const allowed: Record<CampaignStatus, readonly CampaignStatus[]> = {
    draft: ['active', 'archived'],
    active: ['paused', 'archived'],
    paused: ['active', 'archived'],
    archived: [],
  };
  return allowed[from].includes(to);
}
