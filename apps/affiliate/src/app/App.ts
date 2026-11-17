/**
 * Expo Router-compatible affiliate application entry contract (ADR-015).
 * Native screens mount these route modules; Expo web remains out of scope.
 */

import { resolveAffiliateRoute } from '../navigation/routes';
import { buildAffiliateShell } from '../shell/AffiliateShell';
import type { AffiliateSession } from '../lib/session';
import { loginCopy, type LoginScreenProps } from '../screens/LoginScreen';
import { dashboardCopy } from '../screens/DashboardScreen';
import { linksCopy } from '../screens/LinksScreen';
import { postbacksCopy } from '../screens/PostbacksScreen';
import { notificationsCopy } from '../screens/NotificationsScreen';
import { invoicesCopy } from '../screens/InvoicesScreen';
import { profileCopy } from '../screens/ProfileScreen';

export const AFFILIATE_APP_INFO = {
  name: 'AFFLUXA Affiliate',
  platform: 'expo-native',
  expoWeb: 'out_of_scope',
} as const;

export const AFFILIATE_SCREEN_REGISTRY = {
  '/login': loginCopy,
  '/dashboard': dashboardCopy,
  '/links': linksCopy,
  '/postbacks': postbacksCopy,
  '/notifications': notificationsCopy,
  '/invoices': invoicesCopy,
  '/profile': profileCopy,
} as const;

export type AffiliateAppState = {
  session: AffiliateSession | null;
  path: string;
  shell: ReturnType<typeof buildAffiliateShell> | null;
  screen: keyof typeof AFFILIATE_SCREEN_REGISTRY | '/login';
};

export function bootstrapAffiliateApp(input: {
  path: string;
  session: AffiliateSession | null;
  brand?: string;
}): AffiliateAppState {
  const decision = resolveAffiliateRoute(input.path, input.session);
  const path =
    decision.action === 'redirect' ? decision.to : decision.path;

  const authenticated = Boolean(input.session && path !== '/login');
  return {
    session: input.session,
    path,
    shell: authenticated
      ? buildAffiliateShell({
          brand: input.brand,
          activePath: path,
        })
      : null,
    screen: (path in AFFILIATE_SCREEN_REGISTRY
      ? path
      : '/dashboard') as keyof typeof AFFILIATE_SCREEN_REGISTRY,
  };
}

export type { LoginScreenProps };
