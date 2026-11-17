import { describe, expect, it } from 'vitest';
import { AFFILIATE_APP_INFO, AFFILIATE_SCREEN_REGISTRY, bootstrapAffiliateApp } from './App';

describe('affiliate app bootstrap', () => {
  it('declares Expo native scope and registers portal screens', () => {
    expect(AFFILIATE_APP_INFO.platform).toBe('expo-native');
    expect(AFFILIATE_APP_INFO.expoWeb).toBe('out_of_scope');
    expect(Object.keys(AFFILIATE_SCREEN_REGISTRY)).toEqual(
      expect.arrayContaining([
        '/dashboard',
        '/links',
        '/postbacks',
        '/notifications',
        '/invoices',
        '/profile',
      ]),
    );
  });

  it('bootstraps authenticated shell for dashboard', () => {
    const app = bootstrapAffiliateApp({
      path: '/dashboard',
      session: {
        userId: 'u1',
        role: 'affiliate',
        affiliateId: 'a1',
        isActive: true,
      },
    });
    expect(app.path).toBe('/dashboard');
    expect(app.shell?.nav).toHaveLength(6);
    expect(app.screen).toBe('/dashboard');
  });
});
