import { NextResponse } from 'next/server';
import { TRACKING_PROBE_SLUG } from '@affluxa/shared';
import {
  linkTestArmHtml,
  linkTestCaptureHtml,
  linkTestClearCookie,
  linkTestCookieValue,
  linkTestSetCookie,
} from '@/lib/link-test/browser-capture';
import { readLinkTestToken } from '@/lib/link-test/link-test-token';
import { resolvePublicRedirect } from '@/lib/rotators/rotator-service';

type Params = { params: Promise<{ slug: string }> };

function publicTestUrl(request: Request, url: URL): string {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || url.protocol.replace(':', '');
  if (!host) return url.toString();
  const protocol = proto.endsWith(':') ? proto : `${proto}:`;
  return `${protocol}//${host}${url.pathname}${url.search}`;
}

function secureRequest(request: Request, url: URL): boolean {
  const forwarded = request.headers.get('x-forwarded-proto');
  if (forwarded) return forwarded.split(',')[0]?.trim() === 'https';
  return url.protocol === 'https:';
}

function testPage(body: string, cookie: string): NextResponse {
  return new NextResponse(body, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'set-cookie': cookie,
    },
  });
}

/**
 * Public rotator redirect endpoint (ADR-014).
 * Creates click attribution, selects eligible destination, issues https redirect.
 * A short-lived link-test cookie returns the landing URL instead of counting a click.
 */
export async function GET(request: Request, { params }: Params) {
  const { slug } = await params;
  const url = new URL(request.url);
  const secure = secureRequest(request, url);
  if (slug === TRACKING_PROBE_SLUG) {
    if (url.searchParams.get('arm') === '1') {
      const grant = readLinkTestToken(url.searchParams.get('token') ?? '');
      if (!grant) return new NextResponse('Not found', { status: 404 });
      return testPage(linkTestArmHtml(grant.origin), linkTestSetCookie(url.searchParams.get('token') ?? '', secure));
    }
    return NextResponse.json(
      { ok: true, probe: true },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
          'X-Affluxa-Tracking': 'probe',
        },
      },
    );
  }
  const grant = readLinkTestToken(linkTestCookieValue(request.headers.get('cookie')) ?? '');
  if (grant) {
    return testPage(linkTestCaptureHtml(publicTestUrl(request, url), grant.origin), linkTestClearCookie(secure));
  }
  const result = await resolvePublicRedirect({
    slug,
    searchParams: url.searchParams,
    userAgent: request.headers.get('user-agent'),
    requestHost: request.headers.get('x-forwarded-host') ?? request.headers.get('host'),
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        error: 'rotator_unavailable',
        detail: result.error,
      },
      {
        status: result.status,
        headers: {
          'Cache-Control': 'no-store',
        },
      },
    );
  }

  const response = NextResponse.redirect(result.redirect_url, 302);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-Affluxa-Click-Id', result.click_id);
  return response;
}
