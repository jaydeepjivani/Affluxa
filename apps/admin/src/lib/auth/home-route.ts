/** Where each kind of user lands after signing in (shared login / reset password). */

export const ADMIN_HOME = '/dashboard';
export const PORTAL_HOME = '/portal/dashboard';

export type HomeRole = 'admin' | 'affiliate' | null;

export function roleKind(role: string | null | undefined): HomeRole {
  if (role === 'admin' || role === 'super_admin' || role === 'employee') return 'admin';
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
  const path = normaliseSameSitePath(next);
  if (!path) return home;
  if (path === '/login' || path.startsWith('/login?') || path.startsWith('/reset-password')) return home;
  const inPortal = path === '/portal' || path.startsWith('/portal/') || path.startsWith('/portal?');
  if (kind === 'affiliate') return inPortal ? path : home;
  return inPortal ? home : path;
}

/**
 * Resolve `next` the way a browser would and keep it only if it stays on this site.
 * Rejects backslashes and control characters outright (browsers treat `\` as `/` and drop
 * tabs, so `/\evil.example` would otherwise leave the site), then normalises `..` segments.
 */
export function normaliseSameSitePath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || /[\\\u0000-\u001f\u007f]/.test(next)) return null;
  let decoded = next;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return null;
  }
  if (decoded.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(decoded)) return null;
  try {
    const base = 'http://same.site';
    const url = new URL(next, base);
    if (url.origin !== base) return null;
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}
