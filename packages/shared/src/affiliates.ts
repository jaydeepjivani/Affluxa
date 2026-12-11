import { defaultHostBrand, HOST_BRAND_HOSTS, isHostBrandHostname } from './host-brands';
import { normalizeHost } from './tracking-host-gate';

export { normalizeHost };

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
  /**
   * Company site this partner belongs to, such as leads.adafftech.com.
   * Sign-in on that site opens this affiliate.
   */
  hostname?: string | null;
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
  /** Company site. Null until one is chosen. */
  hostname: string | null;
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

/** Shown when the email is already a login for the same company site. */
export const AFFILIATE_EMAIL_EXISTS = 'An account with that email already exists for this company.';

export const AFFILIATE_SIGN_IN_WRONG_SITE = 'No account for this email on this site.';

export const AFFILIATE_SIGN_IN_NEED_SITE = 'Sign in on your company site to open the right account.';

export function normalizeAffiliateEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizeCompanyKey(name: string): string {
  return name.trim().toLowerCase();
}

/** Company sites an affiliate can belong to. A new host in this list is picked up the same way. */
export function companyHostOptions(): { hostname: string; label: string }[] {
  return HOST_BRAND_HOSTS.map((hostname) => ({
    hostname,
    label: defaultHostBrand(hostname)?.label ?? hostname,
  }));
}

export function companyHostLabel(hostname: string | null | undefined): string {
  if (!hostname) return '';
  return defaultHostBrand(hostname)?.label ?? hostname;
}

export type AffiliateEmailOwner = {
  email: string | null;
  /** Company site, such as leads.adafftech.com. Staff profiles have none. */
  hostname: string | null;
  affiliateId: string | null;
  kind: 'company' | 'profile';
};

/**
 * Email uniqueness is per company site.
 * `mode: 'company'` ignores the affiliate being saved (its own row and users).
 * `mode: 'user'` ignores that affiliate's stored company email, and still rejects a second user on it.
 */
export function affiliateEmailExistsInCompany(
  email: string,
  hostname: string,
  owners: readonly AffiliateEmailOwner[],
  scope: { mode: 'company' | 'user'; affiliateId?: string | null },
): boolean {
  const emailKey = normalizeAffiliateEmail(email);
  const hostKey = normalizeHost(hostname);
  if (!emailKey || !hostKey) return false;
  return owners.some((owner) => {
    if (!owner.email || normalizeAffiliateEmail(owner.email) !== emailKey) return false;
    if (normalizeHost(owner.hostname) !== hostKey) return false;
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
  /** Company site for an affiliate login. Null for staff. */
  hostname: string | null;
  kind: 'affiliate' | 'staff';
};

export type SignInResolution =
  | { status: 'signin'; authEmail: string }
  | { status: 'denied'; error: string };

/**
 * The site in the address bar picks the affiliate. leads.adafftech.com opens
 * the Adafftech affiliate; crm.adtekneka.com opens the Adtekneka affiliate.
 * Any later company site is matched the same way, by its hostname.
 */
export function resolveSignInAccount(
  accounts: readonly SignInAccount[],
  typedEmail: string,
  requestHost: string | null | undefined,
): SignInResolution {
  const host = normalizeHost(requestHost);
  if (accounts.length === 0) {
    return { status: 'signin', authEmail: normalizeAffiliateEmail(typedEmail) };
  }
  const onHost = accounts.filter(
    (account) => account.kind === 'affiliate' && account.hostname && normalizeHost(account.hostname) === host,
  );
  if (host && onHost.length === 1) return { status: 'signin', authEmail: onHost[0].authEmail };
  if (host && onHost.length > 1) return { status: 'denied', error: AFFILIATE_EMAIL_EXISTS };
  if (accounts.length === 1) {
    const only = accounts[0];
    if (only.kind === 'affiliate' && only.hostname && host && normalizeHost(only.hostname) !== host) {
      return { status: 'denied', error: AFFILIATE_SIGN_IN_WRONG_SITE };
    }
    return { status: 'signin', authEmail: only.authEmail };
  }
  if (!host) return { status: 'denied', error: AFFILIATE_SIGN_IN_NEED_SITE };
  return { status: 'denied', error: AFFILIATE_SIGN_IN_WRONG_SITE };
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
  const hostnameRaw = normalizeOptionalText(data.hostname);
  let hostname: string | null = null;
  if (hostnameRaw) {
    const host = normalizeHost(hostnameRaw);
    if (!isHostBrandHostname(host)) {
      return { ok: false, error: 'Company site is invalid.' };
    }
    hostname = host;
  }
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
      hostname,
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
