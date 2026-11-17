import { describe, expect, it } from 'vitest';
import {
  assertAuthorizedAffiliatePath,
  resolveAffiliateRoute,
} from './routes';
import type { AffiliateSession } from '../lib/session';

const affiliate: AffiliateSession = {
  userId: 'u1',
  role: 'affiliate',
  affiliateId: 'a1',
  isActive: true,
};

describe('affiliate routing', () => {
  it('allows public login without a session', () => {
    expect(resolveAffiliateRoute('/login', null)).toEqual({
      action: 'allow',
      path: '/login',
    });
  });

  it('blocks protected routes without a session', () => {
    const decision = resolveAffiliateRoute('/dashboard', null);
    expect(decision).toEqual({
      action: 'redirect',
      to: '/login',
      reason: 'UNAUTHENTICATED',
    });
  });

  it('allows authorized affiliate portal routes only', () => {
    expect(assertAuthorizedAffiliatePath('/dashboard', affiliate)).toBe(true);
    expect(assertAuthorizedAffiliatePath('/links', affiliate)).toBe(true);
    expect(assertAuthorizedAffiliatePath('/leads', affiliate)).toBe(false);
    expect(assertAuthorizedAffiliatePath('/api/leads', affiliate)).toBe(false);
  });

  it('redirects authenticated users away from login', () => {
    expect(resolveAffiliateRoute('/login', affiliate)).toEqual({
      action: 'redirect',
      to: '/dashboard',
      reason: 'already_authenticated',
    });
  });
});
