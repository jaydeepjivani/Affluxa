import { describe, expect, it } from 'vitest';
import { effectivePermissions } from '@affluxa/shared';
import { filterAdminNav, firstStaffPath, pathAllowed, staffDestination } from './nav-access';

describe('employee navigation', () => {
  const leadsOnly = effectivePermissions('employee', ['leads.read']);

  it('shows only the modules that were assigned', () => {
    const hrefs = filterAdminNav(leadsOnly).flatMap((group) => group.items.map((item) => item.href));
    expect(hrefs).toEqual(['/leads']);
    expect(pathAllowed(leadsOnly, '/leads/abc')).toBe(true);
    expect(pathAllowed(leadsOnly, '/invoices')).toBe(false);
    expect(pathAllowed(leadsOnly, '/tracking-links')).toBe(false);
    expect(pathAllowed(leadsOnly, '/account')).toBe(true);
  });

  it('does not open sibling screens that share an old bundled permission', () => {
    const landingOnly = ['screen:/landing-pages'];
    const hrefs = filterAdminNav(landingOnly).flatMap((group) => group.items.map((item) => item.href));
    expect(hrefs).toEqual(['/landing-pages']);
    expect(pathAllowed(landingOnly, '/campaigns')).toBe(false);
    expect(pathAllowed(landingOnly, '/assignments')).toBe(false);
  });

  it('lands on the first allowed screen and ignores a forbidden next path', () => {
    expect(firstStaffPath(leadsOnly)).toBe('/leads');
    expect(staffDestination(leadsOnly, '/invoices')).toBe('/leads');
    expect(staffDestination(leadsOnly, '/leads?status=new')).toBe('/leads?status=new');
    expect(firstStaffPath([])).toBe('/account');
  });

  it('keeps the full menu for an admin', () => {
    const admin = effectivePermissions('admin');
    expect(filterAdminNav(admin).some((group) => group.items.some((item) => item.href === '/employees'))).toBe(true);
    expect(pathAllowed(admin, '/dashboard')).toBe(true);
  });
});
