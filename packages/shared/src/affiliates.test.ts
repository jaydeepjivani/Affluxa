import { describe, expect, it } from 'vitest';
import {
  managerOptionLabel,
  sanitizeAffiliateSearch,
  toAffiliateSafeCompany,
  readOptionalAffiliatePassword,
  validateAffiliateInvite,
  validateAffiliateLoginPassword,
  validateAffiliateWrite,
} from './affiliates';

describe('affiliate validation', () => {
  it('accepts a valid create/update payload', () => {
    const result = validateAffiliateWrite({
      name: 'Acme Media',
      legal_name: 'Acme Media LLC',
      company_email: 'ops@acme.test',
      company_address: '1 Main St',
      primary_contact_name: 'Pat',
      status: 'active',
      external_affiliate_id: 'CI4-100',
      internal_notes: 'Trusted partner',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.name).toBe('Acme Media');
      expect(result.value.status).toBe('active');
    }
  });

  it('rejects blank name and invalid status/email', () => {
    expect(validateAffiliateWrite({ name: '  ', status: 'active' }).ok).toBe(false);
    expect(validateAffiliateWrite({ name: 'X', status: 'weird' }).ok).toBe(false);
    expect(
      validateAffiliateWrite({ name: 'X', status: 'active', company_email: 'not-an-email' })
        .ok,
    ).toBe(false);
  });

  it('validates invite emails', () => {
    expect(validateAffiliateInvite({ email: 'user@example.com' }).ok).toBe(true);
    expect(validateAffiliateInvite({ email: 'bad' }).ok).toBe(false);
  });

  it('accepts a matching portal password and rejects short or mismatched ones', () => {
    const ok = validateAffiliateLoginPassword('portal-pass-1', 'portal-pass-1');
    expect(ok).toEqual({ ok: true, password: 'portal-pass-1' });
    expect(validateAffiliateLoginPassword('short', 'short').ok).toBe(false);
    expect(validateAffiliateLoginPassword('portal-pass-1', 'portal-pass-2').ok).toBe(false);
    expect(validateAffiliateLoginPassword('', '').ok).toBe(false);
  });

  it('treats a blank password as no portal login', () => {
    expect(readOptionalAffiliatePassword({ password: '', password_confirm: '' })).toEqual({ ok: true, password: null });
    const blank = readOptionalAffiliatePassword({});
    expect(blank.ok && blank.password).toBeNull();
    const set = readOptionalAffiliatePassword({ password: 'portal-pass-1', password_confirm: 'portal-pass-1' });
    expect(set).toEqual({ ok: true, password: 'portal-pass-1' });
    expect(readOptionalAffiliatePassword({ password: 'portal-pass-1', password_confirm: '' }).ok).toBe(false);
  });

  it('strips internal notes from affiliate-safe projection', () => {
    const safe = toAffiliateSafeCompany({
      id: '1',
      name: 'Acme',
      internal_notes: 'secret',
    });
    expect(safe).toEqual({ id: '1', name: 'Acme' });
    expect('internal_notes' in safe).toBe(false);
  });

  it('accepts a manager id and rejects a non-uuid', () => {
    const ok = validateAffiliateWrite({ name: 'Acme', status: 'active', manager_id: '11111111-1111-4111-8111-111111111111' });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.value.manager_id).toBe('11111111-1111-4111-8111-111111111111');
    expect(validateAffiliateWrite({ name: 'Acme', status: 'active', manager_id: 'nope' }).ok).toBe(false);
    const cleared = validateAffiliateWrite({ name: 'Acme', status: 'active', manager_id: '  ' });
    expect(cleared.ok).toBe(true);
    if (cleared.ok) expect(cleared.value.manager_id).toBeNull();
  });

  it('labels a manager by DBA and adds the person name when it differs', () => {
    expect(managerOptionLabel('North Desk', 'Ada')).toBe('North Desk · Ada');
    expect(managerOptionLabel('North Desk', 'north desk')).toBe('North Desk');
    expect(managerOptionLabel('', 'Ada')).toBe('Ada');
  });

  it('sanitizes PostgREST filter metacharacters from search input', () => {
    expect(sanitizeAffiliateSearch('acme%,other')).toBe('acme other');
    expect(sanitizeAffiliateSearch('  (x)._  ')).toBe('x');
  });
});
