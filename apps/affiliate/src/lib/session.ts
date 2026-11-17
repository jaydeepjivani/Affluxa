import type { AppRole } from '@affluxa/shared';
import { isAdminRole } from '@affluxa/shared';

export type AffiliateSession = {
  userId: string;
  role: AppRole;
  affiliateId: string | null;
  isActive: boolean;
};

export type SessionGateResult =
  | { ok: true; session: AffiliateSession }
  | { ok: false; reason: 'UNAUTHENTICATED' | 'INACTIVE' | 'FORBIDDEN' | 'PROFILE_REQUIRED' };

/**
 * Affiliate portal gate: only active affiliate roles with a company binding may proceed.
 * Admin identities are rejected from the affiliate app surface.
 */
export function gateAffiliateSession(
  session: AffiliateSession | null,
): SessionGateResult {
  if (!session) {
    return { ok: false, reason: 'UNAUTHENTICATED' };
  }
  if (!session.isActive) {
    return { ok: false, reason: 'INACTIVE' };
  }
  if (isAdminRole(session.role)) {
    return { ok: false, reason: 'FORBIDDEN' };
  }
  if (session.role !== 'affiliate' || !session.affiliateId) {
    return { ok: false, reason: 'PROFILE_REQUIRED' };
  }
  return { ok: true, session };
}

export function publicAffiliateRoutes(): string[] {
  return ['/login', '/reset-password'];
}

export function isAffiliatePublicRoute(path: string): boolean {
  return publicAffiliateRoutes().some(
    (route) => path === route || path.startsWith(`${route}/`),
  );
}
