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
    // Help stays in the footer (helpHref), not a sidebar group.
    const sidebarNav = ADMIN_NAV.filter((item) => item.href !== '/help');
    expect([...hrefs].sort()).toEqual(sidebarNav.map((item) => item.href).sort());
  });

  it('marks nested routes active', async () => {
    const { isNavItemActive } = await import('./nav');
    expect(isNavItemActive('/campaigns', '/campaigns/abc')).toBe(true);
    expect(isNavItemActive('/campaigns', '/campaign-parameters')).toBe(false);
    expect(isNavItemActive('/dashboard', undefined)).toBe(false);
    const { activeNavHref } = await import('./nav');
    expect(activeNavHref(['/tracking-links', '/tracking-links/test'], '/tracking-links/test')).toBe('/tracking-links/test');
    expect(activeNavHref(['/tracking-links', '/tracking-links/test'], '/tracking-links/new')).toBe('/tracking-links');
  });
});

describe('focused sidebar', () => {
  it('opens the group holding the current page (nested routes too)', async () => {
    const { activeNavGroup } = await import('./nav');
    expect(activeNavGroup('/leads/abc')?.id).toBe('traffic');
    expect(activeNavGroup('/notification-logs')?.id).toBe('messaging');
    expect(activeNavGroup('/help')).toBeNull();
    expect(activeNavGroup(undefined)).toBeNull();
  });

  it('gives every group an icon and only uses real pages for phone tabs', async () => {
    const { ADMIN_MOBILE_TABS, ADMIN_NAV_GROUPS, NAV_ICONS } = await import('./nav');
    for (const group of ADMIN_NAV_GROUPS) expect(NAV_ICONS[group.id]).toBeTruthy();
    for (const tab of ADMIN_MOBILE_TABS) expect(ADMIN_NAV.some((item) => item.href === tab.href)).toBe(true);
    expect(ADMIN_MOBILE_TABS).toHaveLength(4);
  });
});
