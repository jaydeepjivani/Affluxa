import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, AFFILIATE_NAV, assertNoAffiliateLeadsNav } from './nav';

describe('navigation foundation', () => {
  it('includes admin system configuration and excludes affiliate leads', () => {
    expect(ADMIN_NAV.some((item) => item.href === '/system')).toBe(true);
    expect(ADMIN_NAV.some((item) => item.href === '/platform-links')).toBe(true);
    expect(ADMIN_NAV.some((item) => item.href === '/help')).toBe(true);
    expect(assertNoAffiliateLeadsNav()).toBe(true);
    expect(AFFILIATE_NAV).toHaveLength(6);
  });
});

describe('grouped admin navigation', () => {
  it('lists every admin nav item exactly once', async () => {
    const { ADMIN_NAV_GROUPS } = await import('./nav');
    const hrefs = ADMIN_NAV_GROUPS.flatMap((group) => group.items.map((item) => item.href));
    expect([...hrefs].sort()).toEqual(ADMIN_NAV.map((item) => item.href).sort());
  });

  it('marks nested routes active', async () => {
    const { isNavItemActive } = await import('./nav');
    expect(isNavItemActive('/campaigns', '/campaigns/abc')).toBe(true);
    expect(isNavItemActive('/campaigns', '/campaign-parameters')).toBe(false);
    expect(isNavItemActive('/dashboard', undefined)).toBe(false);
  });
});
