export const PARAMETER_PROFILE_STATUSES = ['draft', 'active', 'archived'] as const;
export type ParameterProfileStatus = (typeof PARAMETER_PROFILE_STATUSES)[number];

export const CANONICAL_TRACKING_PARAMS = [
  'click_id',
  'affiliate_id',
  'campaign_id',
  'sub1',
  'sub2',
  'sub3',
  'sub4',
  'sub5',
  'source',
] as const;

export const RESERVED_INTERNAL_KEYS = [
  'role',
  'admin',
  'service_role',
  'internal_',
  'lead_',
  'customer_',
  'dynamic_fields',
  'password',
  'secret',
  'token',
] as const;

export type ParameterProfileRecord = {
  id: string;
  campaign_id: string;
  name: string;
  status: ParameterProfileStatus;
  description: string;
  created_at: string;
  updated_at: string;
};

export type ParameterMappingRecord = {
  id: string;
  profile_id: string;
  landing_page_id: string | null;
  source_key: string;
  destination_param: string;
  macro_template: string | null;
  is_required: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type ParameterProfileWriteInput = {
  campaign_id: string;
  name: string;
  status: ParameterProfileStatus;
  description: string;
  /** Existing profile whose mappings are copied onto this new profile. Not stored. */
  source_profile_id?: string;
};

export type ParameterMappingWriteInput = {
  profile_id: string;
  landing_page_id: string | null;
  source_key: string;
  destination_param: string;
  macro_template: string | null;
  is_required: boolean;
  sort_order: number;
};

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function normalizeKey(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

export function isReservedInternalKey(key: string): boolean {
  const normalized = key.trim().toLowerCase();
  if (!normalized) return true;
  return RESERVED_INTERNAL_KEYS.some((reserved) =>
    reserved.endsWith('_')
      ? normalized.startsWith(reserved)
      : normalized === reserved || normalized.includes(reserved),
  );
}

export function validateParameterProfileWrite(
  input: unknown,
): { ok: true; value: ParameterProfileWriteInput } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Profile payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const campaign_id = String(data.campaign_id ?? '').trim();
  if (!isUuid(campaign_id)) {
    return { ok: false, error: 'campaign_id must be a valid UUID.' };
  }
  const name = String(data.name ?? '').trim();
  if (!name) return { ok: false, error: 'name is required.' };
  if (name.length > 120) return { ok: false, error: 'name must be at most 120 characters.' };
  const status = String(data.status ?? 'draft');
  if (!(PARAMETER_PROFILE_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, error: 'status is invalid.' };
  }
  const sourceRaw = data.source_profile_id;
  let source_profile_id: string | undefined;
  if (sourceRaw != null && String(sourceRaw).trim() !== '') {
    source_profile_id = String(sourceRaw).trim();
    if (!isUuid(source_profile_id)) {
      return { ok: false, error: 'source_profile_id must be a valid UUID.' };
    }
  }
  return {
    ok: true,
    value: {
      campaign_id,
      name,
      status: status as ParameterProfileStatus,
      description: String(data.description ?? ''),
      ...(source_profile_id ? { source_profile_id } : {}),
    },
  };
}

export function validateParameterMappingWrite(
  input: unknown,
): { ok: true; value: ParameterMappingWriteInput } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Mapping payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const profile_id = String(data.profile_id ?? '').trim();
  if (!isUuid(profile_id)) {
    return { ok: false, error: 'profile_id must be a valid UUID.' };
  }

  const landingRaw = data.landing_page_id;
  let landing_page_id: string | null = null;
  if (landingRaw != null && String(landingRaw).trim() !== '') {
    landing_page_id = String(landingRaw).trim();
    if (!isUuid(landing_page_id)) {
      return { ok: false, error: 'landing_page_id must be a valid UUID.' };
    }
  }

  const source_key = normalizeKey(data.source_key);
  const destination_param = normalizeKey(data.destination_param);
  if (!source_key) return { ok: false, error: 'source_key is required.' };
  if (!destination_param) return { ok: false, error: 'destination_param is required.' };
  if (!/^[a-z0-9_]+$/.test(source_key) || !/^[a-z0-9_]+$/.test(destination_param)) {
    return {
      ok: false,
      error: 'parameter keys must be lowercase alphanumeric/underscore.',
    };
  }
  if (isReservedInternalKey(source_key) || isReservedInternalKey(destination_param)) {
    return { ok: false, error: 'reserved/internal parameter keys are not allowed.' };
  }

  let macro_template: string | null = null;
  if (data.macro_template != null && String(data.macro_template).trim() !== '') {
    macro_template = String(data.macro_template).trim();
    if (macro_template.length > 200) {
      return { ok: false, error: 'macro_template must be at most 200 characters.' };
    }
    // Disallow macros that would expand reserved/internal lead fields.
    if (/\{[^}]*(lead|customer|dynamic|secret|token|role)[^}]*\}/i.test(macro_template)) {
      return { ok: false, error: 'macro_template references protected fields.' };
    }
  }

  const sort_order = Number(data.sort_order ?? 0);
  if (!Number.isInteger(sort_order) || sort_order < 0) {
    return { ok: false, error: 'sort_order must be a non-negative integer.' };
  }

  return {
    ok: true,
    value: {
      profile_id,
      landing_page_id,
      source_key,
      destination_param,
      macro_template,
      is_required: Boolean(data.is_required),
      sort_order,
    },
  };
}
