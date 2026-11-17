import { describe, expect, it } from 'vitest';
import {
  toAffiliateSafeCompany,
  validateAffiliateInvite,
  validateAffiliateWrite,
} from '@affluxa/shared';

describe('M02.1 affiliate admin domain rules', () => {
  it('requires affiliates.manage for admin mutations (catalog)', async () => {
    const { roleHasPermission } = await import('@affluxa/shared');
    expect(roleHasPermission('admin', 'affiliates.manage')).toBe(true);
    expect(roleHasPermission('affiliate', 'affiliates.manage')).toBe(false);
  });

  it('rejects invalid write/invite payloads before persistence', () => {
    expect(validateAffiliateWrite({ name: '', status: 'active' }).ok).toBe(false);
    expect(validateAffiliateInvite({ email: 'not-valid' }).ok).toBe(false);
  });

  it('never returns internal notes through affiliate-safe mapper', () => {
    const safe = toAffiliateSafeCompany({
      id: 'a1',
      name: 'Co',
      internal_notes: 'do not leak',
      status: 'active',
    });
    expect(safe).not.toHaveProperty('internal_notes');
  });
});
