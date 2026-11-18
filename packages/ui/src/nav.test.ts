import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, AFFILIATE_NAV, assertNoAffiliateLeadsNav } from './nav';

describe('navigation foundation', () => {
  it('includes admin system configuration and excludes affiliate leads', () => {
    expect(ADMIN_NAV.some((item) => item.href === '/system')).toBe(true);
    expect(ADMIN_NAV.some((item) => item.href === '/platform-links')).toBe(true);
    expect(assertNoAffiliateLeadsNav()).toBe(true);
    expect(AFFILIATE_NAV).toHaveLength(6);
  });
});
