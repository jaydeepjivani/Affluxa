import { isReservedInternalKey } from './campaign-parameters';
import { isLeadStatus, type LeadStatus } from './lead-projection';

export const FIELD_MAPPING_TYPES = [
  'string',
  'number',
  'boolean',
  'datetime',
  'json',
] as const;
export type FieldMappingType = (typeof FIELD_MAPPING_TYPES)[number];

/** Canonical destinations that mappings may target. */
export const CANONICAL_LEAD_TARGETS = [
  'external_lead_id',
  'campaign_id',
  'affiliate_id',
  'status',
  'region',
  'country',
  'payout',
  'currency',
  'filter_reason',
  'created_at',
  'accepted_at',
  'sold_at',
  'tracking.click_id',
  'tracking.rotator_id',
  'tracking.destination_id',
  'tracking.landing_page_id',
  'tracking.subid',
  'tracking.subid1',
  'tracking.subid2',
  'tracking.subid3',
  'fields.*',
] as const;

/** Targets that must never be overwritten via mapping (internal protected). */
export const PROTECTED_MAPPING_TARGETS = [
  'id',
  'integration_id',
  'internal_id',
  'role',
  'service_role',
  'created_by',
  'admin_notes',
] as const;

export type FieldMappingRule = {
  id?: string;
  source_path: string;
  target_path: string;
  value_type: FieldMappingType;
  required: boolean;
  default_value: string | null;
};

export type StatusMappingRule = {
  source_status: string;
  target_status: LeadStatus;
};

export type MappingConfig = {
  field_mappings: FieldMappingRule[];
  status_mappings: StatusMappingRule[];
};

export type MappingWriteInput = {
  source_path: string;
  target_path: string;
  value_type: FieldMappingType;
  required: boolean;
  default_value: string | null;
};

function getByPath(obj: unknown, path: string): unknown {
  if (!path) return undefined;
  const parts = path.split('.');
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

function setByPath(obj: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.');
  let cur: Record<string, unknown> = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i]!;
    if (!cur[part] || typeof cur[part] !== 'object') {
      cur[part] = {};
    }
    cur = cur[part] as Record<string, unknown>;
  }
  cur[parts[parts.length - 1]!] = value;
}

export function isProtectedMappingTarget(targetPath: string): boolean {
  const normalized = targetPath.trim().toLowerCase();
  if (!normalized) return true;
  if (PROTECTED_MAPPING_TARGETS.some((p) => normalized === p || normalized.startsWith(`${p}.`))) {
    return true;
  }
  if (isReservedInternalKey(normalized.replace(/\./g, '_'))) {
    return true;
  }
  return false;
}

export function validateFieldMappingWrite(
  input: unknown,
): { ok: true; value: MappingWriteInput } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Mapping payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const source_path = String(data.source_path ?? '').trim();
  const target_path = String(data.target_path ?? '').trim();
  if (!source_path) return { ok: false, error: 'source_path is required.' };
  if (!target_path) return { ok: false, error: 'target_path is required.' };
  if (!/^[A-Za-z0-9_.\[\]*-]+$/.test(source_path) || !/^[A-Za-z0-9_.*-]+$/.test(target_path)) {
    return { ok: false, error: 'mapping paths contain invalid characters.' };
  }
  if (isProtectedMappingTarget(target_path)) {
    return { ok: false, error: 'target_path is protected and cannot be mapped.' };
  }
  const value_type = String(data.value_type ?? 'string');
  if (!(FIELD_MAPPING_TYPES as readonly string[]).includes(value_type)) {
    return { ok: false, error: 'value_type is invalid.' };
  }
  const default_value =
    data.default_value == null || String(data.default_value) === ''
      ? null
      : String(data.default_value);
  return {
    ok: true,
    value: {
      source_path,
      target_path,
      value_type: value_type as FieldMappingType,
      required: Boolean(data.required),
      default_value,
    },
  };
}

export function validateStatusMappingWrite(
  input: unknown,
): { ok: true; value: StatusMappingRule } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Status mapping must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const source_status = String(data.source_status ?? '').trim().toLowerCase();
  const target_status = String(data.target_status ?? '').trim().toLowerCase();
  if (!source_status) return { ok: false, error: 'source_status is required.' };
  if (!isLeadStatus(target_status)) {
    return { ok: false, error: 'target_status is not a canonical status.' };
  }
  return { ok: true, value: { source_status, target_status } };
}

function coerceValue(
  raw: unknown,
  valueType: FieldMappingType,
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (raw == null || raw === '') {
    return { ok: true, value: null };
  }
  switch (valueType) {
    case 'string':
      return { ok: true, value: String(raw) };
    case 'number': {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(n)) return { ok: false, error: 'Expected number.' };
      return { ok: true, value: n };
    }
    case 'boolean': {
      if (typeof raw === 'boolean') return { ok: true, value: raw };
      const s = String(raw).toLowerCase();
      if (['1', 'true', 'yes'].includes(s)) return { ok: true, value: true };
      if (['0', 'false', 'no'].includes(s)) return { ok: true, value: false };
      return { ok: false, error: 'Expected boolean.' };
    }
    case 'datetime': {
      const s = String(raw);
      if (!Number.isFinite(Date.parse(s))) return { ok: false, error: 'Expected datetime.' };
      return { ok: true, value: s };
    }
    case 'json':
      if (typeof raw === 'string') {
        try {
          return { ok: true, value: JSON.parse(raw) };
        } catch {
          return { ok: false, error: 'Expected JSON.' };
        }
      }
      return { ok: true, value: raw };
    default:
      return { ok: false, error: 'Unknown type.' };
  }
}

/**
 * Apply configured mappings onto a source payload.
 * Unknown/invalid mappings fail safely without writing protected fields.
 * Unmapped remainder under `fields` is preserved when `preserveDynamicFields` is true.
 */
export function applyFieldMappings(
  source: unknown,
  config: MappingConfig,
  options?: { preserveDynamicFields?: boolean },
): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  if (!source || typeof source !== 'object') {
    return { ok: false, error: 'Source payload must be an object.' };
  }
  const out: Record<string, unknown> = {};
  const dynamic: Record<string, unknown> = {};

  for (const rule of config.field_mappings) {
    if (isProtectedMappingTarget(rule.target_path)) {
      return { ok: false, error: `Protected target blocked: ${rule.target_path}` };
    }
    let raw = getByPath(source, rule.source_path);
    if ((raw == null || raw === '') && rule.default_value != null) {
      raw = rule.default_value;
    }
    if ((raw == null || raw === '') && rule.required) {
      return { ok: false, error: `Missing required source path: ${rule.source_path}` };
    }
    if (raw == null || raw === '') continue;
    const coerced = coerceValue(raw, rule.value_type);
    if (!coerced.ok) {
      return { ok: false, error: `Mapping ${rule.source_path}: ${coerced.error}` };
    }
    if (rule.target_path === 'fields.*' || rule.target_path.startsWith('fields.')) {
      if (rule.target_path === 'fields.*' && coerced.value && typeof coerced.value === 'object') {
        Object.assign(dynamic, coerced.value as Record<string, unknown>);
      } else {
        const key = rule.target_path.slice('fields.'.length);
        dynamic[key] = coerced.value;
      }
    } else if (rule.target_path === 'status') {
      const mapped = mapStatus(String(coerced.value), config.status_mappings);
      if (!mapped.ok) return mapped;
      setByPath(out, 'status', mapped.value);
    } else {
      setByPath(out, rule.target_path, coerced.value);
    }
  }

  if (options?.preserveDynamicFields !== false) {
    const sourceFields = (source as Record<string, unknown>).fields;
    if (sourceFields && typeof sourceFields === 'object' && !Array.isArray(sourceFields)) {
      Object.assign(dynamic, sourceFields as Record<string, unknown>);
    }
  }
  if (Object.keys(dynamic).length > 0) {
    out.fields = dynamic;
  }
  return { ok: true, value: out };
}

export function mapStatus(
  sourceStatus: string,
  rules: StatusMappingRule[],
): { ok: true; value: LeadStatus } | { ok: false; error: string } {
  const normalized = sourceStatus.trim().toLowerCase();
  if (isLeadStatus(normalized)) {
    return { ok: true, value: normalized };
  }
  const hit = rules.find((r) => r.source_status === normalized);
  if (!hit) {
    return { ok: false, error: `Unknown status mapping for: ${sourceStatus}` };
  }
  return { ok: true, value: hit.target_status };
}

/** Identity mapping used when no custom mappings are configured. */
export const DEFAULT_IDENTITY_MAPPING: MappingConfig = {
  field_mappings: [
    {
      source_path: 'lead.external_lead_id',
      target_path: 'external_lead_id',
      value_type: 'string',
      required: true,
      default_value: null,
    },
    {
      source_path: 'lead.campaign_id',
      target_path: 'campaign_id',
      value_type: 'string',
      required: false,
      default_value: null,
    },
    {
      source_path: 'lead.affiliate_id',
      target_path: 'affiliate_id',
      value_type: 'string',
      required: false,
      default_value: null,
    },
    {
      source_path: 'lead.status',
      target_path: 'status',
      value_type: 'string',
      required: false,
      default_value: 'created',
    },
    {
      source_path: 'lead.region',
      target_path: 'region',
      value_type: 'string',
      required: false,
      default_value: null,
    },
    {
      source_path: 'lead.country',
      target_path: 'country',
      value_type: 'string',
      required: false,
      default_value: null,
    },
    {
      source_path: 'lead.payout',
      target_path: 'payout',
      value_type: 'number',
      required: false,
      default_value: null,
    },
    {
      source_path: 'lead.currency',
      target_path: 'currency',
      value_type: 'string',
      required: false,
      default_value: null,
    },
    {
      source_path: 'lead.tracking',
      target_path: 'tracking',
      value_type: 'json',
      required: false,
      default_value: null,
    },
    {
      source_path: 'lead.fields',
      target_path: 'fields.*',
      value_type: 'json',
      required: false,
      default_value: null,
    },
    {
      source_path: 'lead.metadata',
      target_path: 'metadata',
      value_type: 'json',
      required: false,
      default_value: null,
    },
  ],
  status_mappings: [],
};
