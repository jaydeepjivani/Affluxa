import { AFFILIATE_PORTAL_NAV, isAffiliatePortalRoute } from '@affluxa/shared';
import {
  isAffiliatePublicRoute,
  type AffiliateSession,
  gateAffiliateSession,
} from '../lib/session';

export const AFFILIATE_APP_NAV = AFFILIATE_PORTAL_NAV;

export type AffiliateRouteDecision =
  | { action: 'allow'; path: string }
  | { action: 'redirect'; to: '/login' | '/dashboard'; reason: string };

/**
 * Authenticated routing for the Expo affiliate shell.
 * Public routes stay reachable; protected routes require an active affiliate.
 */
export function resolveAffiliateRoute(
  path: string,
  session: AffiliateSession | null,
): AffiliateRouteDecision {
  const normalized = path.split('?')[0] || '/';

  if (isAffiliatePublicRoute(normalized)) {
    const gate = gateAffiliateSession(session);
    if (gate.ok && (normalized === '/login' || normalized.startsWith('/login/'))) {
      return { action: 'redirect', to: '/dashboard', reason: 'already_authenticated' };
    }
    return { action: 'allow', path: normalized };
  }

  if (!isAffiliatePortalRoute(normalized) && normalized !== '/') {
    return { action: 'redirect', to: '/dashboard', reason: 'unknown_route' };
  }

  const gate = gateAffiliateSession(session);
  if (!gate.ok) {
    return { action: 'redirect', to: '/login', reason: gate.reason };
  }

  if (normalized === '/') {
    return { action: 'redirect', to: '/dashboard', reason: 'root' };
  }

  return { action: 'allow', path: normalized };
}

export function assertAuthorizedAffiliatePath(
  path: string,
  session: AffiliateSession | null,
): boolean {
  const decision = resolveAffiliateRoute(path, session);
  return decision.action === 'allow';
}
