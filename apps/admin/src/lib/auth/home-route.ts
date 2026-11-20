/** Where each kind of user lands after signing in (shared login / reset password). */

export const ADMIN_HOME = '/dashboard';
export const PORTAL_HOME = '/portal/dashboard';

export type HomeRole = 'admin' | 'affiliate' | null;

export function roleKind(role: string | null | undefined): HomeRole {
  if (role === 'admin' || role === 'super_admin') return 'admin';
  if (role === 'affiliate') return 'affiliate';
  return null;
}

export function homeFor(kind: HomeRole): string {
  return kind === 'affiliate' ? PORTAL_HOME : ADMIN_HOME;
}

/**
 * A `next` path is honoured only when it is a same-site path that belongs to the user's
 * area (affiliates stay in /portal, admins outside it); otherwise their home is used.
 */
export function safeNextFor(kind: HomeRole, next: string | null | undefined): string {
  const home = homeFor(kind);
  if (!next || !next.startsWith('/') || next.startsWith('//')) return home;
  if (next === '/login' || next.startsWith('/login?') || next.startsWith('/reset-password')) return home;
  const inPortal = next === '/portal' || next.startsWith('/portal/') || next.startsWith('/portal?');
  if (kind === 'affiliate') return inPortal ? next : home;
  return inPortal ? home : next;
}
