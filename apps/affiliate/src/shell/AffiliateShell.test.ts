import { describe, expect, it } from 'vitest';
import {
  affiliateShellHasLeadsNav,
  buildAffiliateShell,
} from './AffiliateShell';

describe('AffiliateShell', () => {
  it('marks the active route and excludes leads', () => {
    const shell = buildAffiliateShell({ activePath: '/links' });
    expect(shell.brand).toBe('AFFLUXA');
    expect(shell.nav.find((item) => item.href === '/links')?.active).toBe(true);
    expect(affiliateShellHasLeadsNav(shell)).toBe(false);
    expect(shell.accessibility.navLandmark).toBe('navigation');
  });
});
