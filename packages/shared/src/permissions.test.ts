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

  it('grants rotator management to admins only', () => {
    expect(roleHasPermission('admin', 'rotators.manage')).toBe(true);
    expect(roleHasPermission('super_admin', 'rotators.manage')).toBe(true);
    expect(roleHasPermission('affiliate', 'rotators.manage')).toBe(false);
  });

  it('grants WhatsApp management and notification log read to admins only', () => {
    expect(roleHasPermission('admin', 'whatsapp.manage')).toBe(true);
    expect(roleHasPermission('admin', 'notifications.read')).toBe(true);
    expect(roleHasPermission('affiliate', 'whatsapp.manage')).toBe(false);
    expect(roleHasPermission('affiliate', 'notifications.read')).toBe(false);
  });

  it('grants invoice management to admins only', () => {
    expect(roleHasPermission('admin', 'invoices.manage')).toBe(true);
    expect(roleHasPermission('super_admin', 'invoices.manage')).toBe(true);
    expect(roleHasPermission('affiliate', 'invoices.manage')).toBe(false);
  });

  it('grants reports read/export to admins only', () => {
    expect(roleHasPermission('admin', 'reports.read')).toBe(true);
    expect(roleHasPermission('admin', 'reports.export')).toBe(true);
    expect(roleHasPermission('affiliate', 'reports.read')).toBe(false);
    expect(roleHasPermission('affiliate', 'reports.export')).toBe(false);
  });

  it('grants affiliate portal self-service permissions without lead access', () => {
    expect(roleHasPermission('affiliate', 'affiliate.links.read')).toBe(true);
    expect(roleHasPermission('affiliate', 'affiliate.postbacks.manage_self')).toBe(
      true,
    );
    expect(roleHasPermission('affiliate', 'affiliate.invoices.upload')).toBe(true);
    expect(roleHasPermission('affiliate', 'leads.manage')).toBe(false);
    expect(roleHasPermission('affiliate', 'rotators.manage')).toBe(false);
  });
});
