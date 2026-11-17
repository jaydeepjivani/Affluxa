import { describe, expect, it } from 'vitest';
import {
  gateAffiliateSession,
  isAffiliatePublicRoute,
  type AffiliateSession,
} from './session';

const base: AffiliateSession = {
  userId: 'u1',
  role: 'affiliate',
  affiliateId: 'a1',
  isActive: true,
};

describe('affiliate session gate', () => {
  it('allows active affiliate sessions', () => {
    expect(gateAffiliateSession(base)).toEqual({ ok: true, session: base });
  });

  it('blocks unauthenticated and inactive users', () => {
    expect(gateAffiliateSession(null).ok).toBe(false);
    expect(gateAffiliateSession({ ...base, isActive: false })).toEqual({
      ok: false,
      reason: 'INACTIVE',
    });
  });

  it('blocks admins and affiliates without company binding', () => {
    const admin = gateAffiliateSession({ ...base, role: 'admin' });
    expect(admin.ok).toBe(false);
    if (!admin.ok) expect(admin.reason).toBe('FORBIDDEN');

    const unbound = gateAffiliateSession({ ...base, affiliateId: null });
    expect(unbound.ok).toBe(false);
    if (!unbound.ok) expect(unbound.reason).toBe('PROFILE_REQUIRED');
  });

  it('exposes login/reset as public routes only', () => {
    expect(isAffiliatePublicRoute('/login')).toBe(true);
    expect(isAffiliatePublicRoute('/reset-password')).toBe(true);
    expect(isAffiliatePublicRoute('/dashboard')).toBe(false);
  });
});
