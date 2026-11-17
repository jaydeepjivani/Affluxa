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
  internal_notes: string;
};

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

function normalizeOptionalText(value: unknown): string | null {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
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
      internal_notes,
    },
  };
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
