import { describe, expect, it } from 'vitest';
import {
  sanitizeAffiliateSearch,
  toAffiliateSafeCompany,
  validateAffiliateInvite,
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

  it('strips internal notes from affiliate-safe projection', () => {
    const safe = toAffiliateSafeCompany({
      id: '1',
      name: 'Acme',
      internal_notes: 'secret',
    });
    expect(safe).toEqual({ id: '1', name: 'Acme' });
    expect('internal_notes' in safe).toBe(false);
  });

  it('sanitizes PostgREST filter metacharacters from search input', () => {
    expect(sanitizeAffiliateSearch('acme%,other')).toBe('acme other');
    expect(sanitizeAffiliateSearch('  (x)._  ')).toBe('x');
  });
});
