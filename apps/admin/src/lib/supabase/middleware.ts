import { appHostsFromEnv, hostSkipsTrackingLookup, trackingHostGate } from '../../../../../packages/shared/src/tracking-host-gate';
import { readVerifiedUser } from '@/lib/auth/verified-user';
import { registeredTrackingHosts } from '@/lib/tracking-domains/registered-hosts';
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC_PATHS = [
  '/login',
  '/reset-password',
  '/auth/callback',
  // Host logos and favicons. The route only returns the file for the request host.
  '/brand-asset',
  // CI4 integration API authenticates via HMAC (v1) or bearer secret (v2), not admin session cookies.
  '/api/v1/integration',
  '/api/v2/integration',
  // Public rotator redirect engine (ADR-014); selection is server-side.
  '/r',
  // GREEN-API delivery callbacks authenticate via shared webhook secret (ADR-033).
  '/api/webhooks/green-api',
];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

export async function updateSession(request: NextRequest) {
  const requestHost = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const appHosts = appHostsFromEnv(process.env);
  const hostGate = trackingHostGate({
    host: requestHost,
    pathname: request.nextUrl.pathname,
    appHosts,
    trackingHosts: hostSkipsTrackingLookup(requestHost, appHosts) ? [] : await registeredTrackingHosts(process.env),
  });
  if (hostGate === 'deny') {
    return NextResponse.json(
      { error: 'not_found' },
      { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Affluxa-Tracking': 'host' } },
    );
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-affluxa-path', request.nextUrl.pathname);
  let response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    if (!isPublicPath(request.nextUrl.pathname)) {
      // F11: API clients need JSON 401, not an HTML login redirect.
      if (request.nextUrl.pathname.startsWith('/api/')) {
        return NextResponse.json(
          { error: 'UNAUTHENTICATED' },
          { status: 401 },
        );
      }
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      loginUrl.searchParams.set('error', 'missing_supabase_env');
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({
          request: { headers: requestHeaders },
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const user = await readVerifiedUser(supabase);

  const { pathname } = request.nextUrl;

  if (!user && !isPublicPath(pathname)) {
    if (pathname.startsWith('/api/')) {
      // Bearer-authenticated affiliate calls still reach the route handler;
      // cookie-less API requests without a public path get JSON 401 here.
      const auth = request.headers.get('authorization');
      if (auth && /^Bearer\s+/i.test(auth)) {
        return response;
      }
      return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Signed-in users skip the login form; `/` sends each role to its own home.
  // With ?error= the page is shown (e.g. an affiliate opening an admin page) so it can't loop.
  if (user && pathname === '/login' && !request.nextUrl.searchParams.has('error')) {
    const home = request.nextUrl.clone();
    home.pathname = '/';
    home.search = '';
    return NextResponse.redirect(home);
  }

  return response;
}
