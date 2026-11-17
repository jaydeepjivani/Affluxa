import { describe, expect, it } from 'vitest';
import {
  affiliateCanAccessLeads,
  assertServerPermission,
  roleHasPermission,
} from './permissions';

describe('permission model', () => {
  it('denies lead access to affiliates and grants to admins', () => {
    expect(roleHasPermission('affiliate', 'leads.read')).toBe(false);
    expect(affiliateCanAccessLeads('affiliate')).toBe(false);
    expect(roleHasPermission('admin', 'leads.read')).toBe(true);
    expect(affiliateCanAccessLeads('admin')).toBe(true);
  });

  it('prevents client-style escalation via server assert', () => {
    expect(() => assertServerPermission('affiliate', 'system.settings.manage')).toThrow(
      /FORBIDDEN/,
    );
    expect(() => assertServerPermission('admin', 'admin.access')).not.toThrow();
  });
});
