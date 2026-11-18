/** M05.7 — Affiliate profile self-service (read-only company fields). */

export type AffiliateProfileView = {
  user_id: string;
  email: string | null;
  display_name: string | null;
  role: 'affiliate';
  is_active: boolean;
  company: {
    id: string;
    name: string;
    legal_name: string | null;
    company_email: string | null;
    company_address: string | null;
    status: string;
  };
  /** Fields the affiliate may update. */
  editable: ['display_name'];
  /** Company + email are read-only at the portal boundary. */
  read_only: [
    'email',
    'company.name',
    'company.legal_name',
    'company.company_email',
    'company.company_address',
    'company.status',
    'role',
  ];
};

export type AffiliateProfileUpdateInput = {
  display_name: string | null;
};

export type AffiliateProfileValidation =
  | { ok: true; value: AffiliateProfileUpdateInput }
  | { ok: false; error: string };

const READ_ONLY_KEYS = new Set([
  'email',
  'role',
  'affiliate_id',
  'is_active',
  'company',
  'name',
  'legal_name',
  'company_email',
  'company_address',
  'status',
]);

/**
 * Validate profile self-update. Rejects tamper attempts on read-only fields.
 */
export function validateAffiliateProfileUpdate(
  input: unknown,
): AffiliateProfileValidation {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Profile payload must be an object.' };
  }
  const data = input as Record<string, unknown>;

  for (const key of Object.keys(data)) {
    if (key === 'display_name') continue;
    if (READ_ONLY_KEYS.has(key) || key.startsWith('company')) {
      return {
        ok: false,
        error: `Field '${key}' is read-only and cannot be changed.`,
      };
    }
    // Unknown keys are rejected to prevent silent privilege probes.
    return {
      ok: false,
      error: `Field '${key}' is not updatable.`,
    };
  }

  if (!('display_name' in data)) {
    return { ok: false, error: 'display_name is required.' };
  }

  const display_name =
    data.display_name == null || data.display_name === ''
      ? null
      : String(data.display_name).trim();

  if (display_name && display_name.length > 200) {
    return { ok: false, error: 'display_name must be at most 200 characters.' };
  }

  return { ok: true, value: { display_name } };
}

export type PasswordChangeInput = {
  current_password: string;
  new_password: string;
};

export type PasswordChangeValidation =
  | { ok: true; value: PasswordChangeInput }
  | { ok: false; error: string };

export function validatePasswordChange(input: unknown): PasswordChangeValidation {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Password payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const current_password = String(data.current_password ?? '');
  const new_password = String(data.new_password ?? '');

  if (!current_password) {
    return { ok: false, error: 'current_password is required.' };
  }
  if (new_password.length < 10) {
    return { ok: false, error: 'new_password must be at least 10 characters.' };
  }
  if (new_password.length > 128) {
    return { ok: false, error: 'new_password must be at most 128 characters.' };
  }
  if (new_password === current_password) {
    return {
      ok: false,
      error: 'new_password must differ from current_password.',
    };
  }

  return { ok: true, value: { current_password, new_password } };
}
