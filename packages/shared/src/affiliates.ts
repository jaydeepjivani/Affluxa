const WRITE_STATUSES = ['active', 'suspended', 'inactive'] as const;
type AffiliateCompanyStatus = (typeof WRITE_STATUSES)[number];

export type AffiliateAdminRecord = {
  id: string;
  name: string;
  legal_name: string | null;
  company_email: string | null;
  company_address: string | null;
  primary_contact_name: string | null;
  status: AffiliateCompanyStatus;
  external_affiliate_id: string | null;
  /** 9-digit public code used in tracking links. */
  short_code?: string | null;
  /** Employee profile that manages this partner. Null until an admin assigns one. */
  manager_id: string | null;
  /** Employee company name (DBA) shown as the manager. */
  manager_dba: string | null;
  manager_display_name: string | null;
  internal_notes: string;
  created_at: string;
  updated_at: string;
  users?: AffiliateUserSummary[];
};

export type AffiliateUserSummary = {
  id: string;
  email: string | null;
  display_name: string | null;
  is_active: boolean;
  role: 'affiliate';
};

export type AffiliateWriteInput = {
  name: string;
  legal_name: string | null;
  company_email: string | null;
  company_address: string | null;
  primary_contact_name: string | null;
  status: AffiliateCompanyStatus;
  external_affiliate_id: string | null;
  /** Null clears the manager. Employees cannot change this; the server assigns them. */
  manager_id: string | null;
  internal_notes: string;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Label for the manager dropdown and list: the employee DBA, plus their name when it differs. */
export function managerOptionLabel(companyName: string | null | undefined, displayName: string | null | undefined): string {
  const dba = (companyName ?? '').trim();
  const name = (displayName ?? '').trim();
  if (dba && name && dba.toLowerCase() !== name.toLowerCase()) return `${dba} · ${name}`;
  return dba || name || 'Employee';
}

export type AffiliateValidation =
  | { ok: true; value: AffiliateWriteInput }
  | { ok: false; error: string };

export type AffiliateInviteInput = {
  email: string;
  display_name: string | null;
};

export type AffiliateInviteValidation =
  | { ok: true; value: AffiliateInviteInput }
  | { ok: false; error: string };

/** Portal passwords match the affiliate profile change rules. */
export const AFFILIATE_PASSWORD_MIN = 10;
export const AFFILIATE_PASSWORD_MAX = 128;

export type AffiliatePasswordValidation =
  | { ok: true; password: string }
  | { ok: false; error: string };

function normalizeOptionalText(value: unknown): string | null {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Shown when the email is already a login for the same company. */
export const AFFILIATE_EMAIL_EXISTS = 'An account with that email already exists for this company.';

/** Shown at sign-in when one email belongs to more than one company. */
export const AFFILIATE_SIGN_IN_CHOOSE_COMPANY = 'This email is used by more than one company. Choose the company.';

export function normalizeAffiliateEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizeCompanyKey(name: string): string {
  return name.trim().toLowerCase();
}

export type AffiliateEmailOwner = {
  email: string | null;
  /** Affiliate company name, or the staff company name for an employee or admin. */
  companyName: string | null;
  affiliateId: string | null;
  kind: 'company' | 'profile';
};

/**
 * Email uniqueness is per company name.
 * `mode: 'company'` ignores the affiliate being saved (its own row and users).
 * `mode: 'user'` ignores that company's stored company email, and still rejects a second user on it.
 */
export function affiliateEmailExistsInCompany(
  email: string,
  companyName: string,
  owners: readonly AffiliateEmailOwner[],
  scope: { mode: 'company' | 'user'; affiliateId?: string | null },
): boolean {
  const emailKey = normalizeAffiliateEmail(email);
  const companyKey = normalizeCompanyKey(companyName);
  if (!emailKey || !companyKey) return false;
  return owners.some((owner) => {
    if (!owner.email || normalizeAffiliateEmail(owner.email) !== emailKey) return false;
    if (normalizeCompanyKey(owner.companyName ?? '') !== companyKey) return false;
    if (scope.mode === 'company' && scope.affiliateId && owner.affiliateId === scope.affiliateId) return false;
    if (
      scope.mode === 'user' &&
      owner.kind === 'company' &&
      scope.affiliateId &&
      owner.affiliateId === scope.affiliateId
    ) {
      return false;
    }
    return true;
  });
}

export function isAuthEmailTakenMessage(message: string | undefined): boolean {
  return Boolean(message && /already|registered|exists/i.test(message));
}

/**
 * Auth emails are unique across the whole project. A second company keeps the
 * real address on the profile and signs in through this tagged address.
 */
export function affiliateScopedAuthEmail(email: string, affiliateId: string): string {
  const normalized = normalizeAffiliateEmail(email);
  const at = normalized.lastIndexOf('@');
  if (at <= 0 || at === normalized.length - 1) return normalized;
  const domain = normalized.slice(at + 1);
  const tag = `aff${affiliateId.replace(/-/g, '').toLowerCase()}`;
  const local = normalized.slice(0, at).replace(/\+.*$/, '');
  const maxLocal = 64 - tag.length - 1;
  const trimmed = (maxLocal > 0 ? local.slice(0, maxLocal) : local.slice(0, 1)) || 'user';
  return `${trimmed}+${tag}@${domain}`;
}

export type SignInAccount = {
  id: string;
  authEmail: string;
  companyName: string;
  kind: 'affiliate' | 'staff';
};

export function signInAccountOptions(accounts: readonly SignInAccount[]): { id: string; label: string }[] {
  return [...accounts]
    .map((account) => {
      const name = account.companyName.trim() || (account.kind === 'affiliate' ? 'Partner' : 'Staff');
      const sharedName = accounts.some(
        (other) =>
          other.id !== account.id &&
          normalizeCompanyKey(other.companyName) === normalizeCompanyKey(account.companyName),
      );
      const role = account.kind === 'affiliate' ? 'partner' : 'staff';
      return { id: account.id, label: sharedName ? `${name} (${role})` : name };
    })
    .sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
}

export type SignInResolution =
  | { status: 'signin'; authEmail: string }
  | { status: 'choose'; companies: { id: string; label: string }[] }
  | { status: 'missing'; companies: { id: string; label: string }[] };

/** One match signs in directly. Several matches wait until the user picks a company. */
export function resolveSignInAccount(
  accounts: readonly SignInAccount[],
  typedEmail: string,
  selectedId: string,
): SignInResolution {
  const companies = signInAccountOptions(accounts);
  const selected = selectedId.trim();
  if (accounts.length === 0) {
    return { status: 'signin', authEmail: normalizeAffiliateEmail(typedEmail) };
  }
  if (accounts.length === 1 && (!selected || accounts[0].id === selected)) {
    return { status: 'signin', authEmail: accounts[0].authEmail };
  }
  if (!selected) return { status: 'choose', companies };
  const match = accounts.find((account) => account.id === selected);
  if (!match) return { status: 'missing', companies };
  return { status: 'signin', authEmail: match.authEmail };
}

export function validateAffiliateWrite(input: unknown): AffiliateValidation {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Affiliate payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const name = String(data.name ?? '').trim();
  if (!name) {
    return { ok: false, error: 'name is required.' };
  }
  if (name.length > 200) {
    return { ok: false, error: 'name must be at most 200 characters.' };
  }

  const status = String(data.status ?? 'active');
  if (!(WRITE_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, error: 'status is invalid.' };
  }

  const company_email = normalizeOptionalText(data.company_email);
  if (company_email && !isEmail(company_email)) {
    return { ok: false, error: 'company_email must be a valid email.' };
  }

  const internal_notes = String(data.internal_notes ?? '');
  if (internal_notes.length > 10000) {
    return { ok: false, error: 'internal_notes must be at most 10000 characters.' };
  }

  const external_affiliate_id = normalizeOptionalText(data.external_affiliate_id);
  const managerRaw = normalizeOptionalText(data.manager_id);
  if (managerRaw && !UUID_RE.test(managerRaw)) {
    return { ok: false, error: 'manager_id must be a valid employee id.' };
  }

  return {
    ok: true,
    value: {
      name,
      legal_name: normalizeOptionalText(data.legal_name),
      company_email,
      company_address: normalizeOptionalText(data.company_address),
      primary_contact_name: normalizeOptionalText(data.primary_contact_name),
      status: status as AffiliateCompanyStatus,
      external_affiliate_id,
      manager_id: managerRaw,
      internal_notes,
    },
  };
}

export function validateAffiliateLoginPassword(
  password: unknown,
  confirm: unknown,
): AffiliatePasswordValidation {
  const value = typeof password === 'string' ? password : '';
  const again = typeof confirm === 'string' ? confirm : '';
  if (!value) return { ok: false, error: 'password is required.' };
  if (value.length < AFFILIATE_PASSWORD_MIN) {
    return { ok: false, error: `password must be at least ${AFFILIATE_PASSWORD_MIN} characters.` };
  }
  if (value.length > AFFILIATE_PASSWORD_MAX) {
    return { ok: false, error: `password must be at most ${AFFILIATE_PASSWORD_MAX} characters.` };
  }
  if (value !== again) return { ok: false, error: 'Passwords do not match.' };
  return { ok: true, password: value };
}

/**
 * A blank password and confirmation means "do not create a portal login".
 * Either field filled must be a valid matching password.
 */
export function readOptionalAffiliatePassword(input: unknown): AffiliatePasswordValidation | { ok: true; password: null } {
  const data = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const password = typeof data.password === 'string' ? data.password : '';
  const confirm = typeof data.password_confirm === 'string' ? data.password_confirm : '';
  if (!password && !confirm) return { ok: true, password: null };
  return validateAffiliateLoginPassword(password, confirm);
}

export function validateAffiliateInvite(input: unknown): AffiliateInviteValidation {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Invite payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const email = String(data.email ?? '').trim().toLowerCase();
  if (!email || !isEmail(email)) {
    return { ok: false, error: 'email must be a valid email.' };
  }
  return {
    ok: true,
    value: {
      email,
      display_name: normalizeOptionalText(data.display_name),
    },
  };
}

/** Affiliate-safe company projection: never includes internal notes. */
export function toAffiliateSafeCompany<T extends { internal_notes?: unknown }>(
  record: T,
): Omit<T, 'internal_notes'> {
  const { internal_notes: _notes, ...safe } = record;
  return safe;
}

/** Sanitize free-text search before embedding in PostgREST `or`/`ilike` filters. */
export function sanitizeAffiliateSearch(value: string): string {
  return value.replace(/[%_,.()]/g, ' ').replace(/\s+/g, ' ').trim();
}
