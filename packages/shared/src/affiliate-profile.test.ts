import { describe, expect, it } from 'vitest';
import {
  validateAffiliateProfileUpdate,
  validatePasswordChange,
} from './affiliate-profile';

describe('affiliate profile', () => {
  it('allows display_name updates only', () => {
    expect(
      validateAffiliateProfileUpdate({ display_name: 'Jay Affiliate' }).ok,
    ).toBe(true);
  });

  it('rejects tampering with read-only company/email fields', () => {
    expect(
      validateAffiliateProfileUpdate({
        display_name: 'X',
        company_email: 'evil@example.com',
      }).ok,
    ).toBe(false);
    expect(
      validateAffiliateProfileUpdate({
        display_name: 'X',
        email: 'evil@example.com',
      }).ok,
    ).toBe(false);
    expect(
      validateAffiliateProfileUpdate({
        display_name: 'X',
        role: 'admin',
      }).ok,
    ).toBe(false);
  });

  it('validates password changes', () => {
    expect(
      validatePasswordChange({
        current_password: 'old-password',
        new_password: 'new-password-1',
      }).ok,
    ).toBe(true);
    expect(
      validatePasswordChange({
        current_password: 'old-password',
        new_password: 'short',
      }).ok,
    ).toBe(false);
  });
});
