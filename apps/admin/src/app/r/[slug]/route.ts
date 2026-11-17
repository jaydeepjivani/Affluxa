import { NextResponse } from 'next/server';
import { resolvePublicRedirect } from '@/lib/rotators/rotator-service';

type Params = { params: Promise<{ slug: string }> };

/**
 * Public rotator redirect endpoint (ADR-014).
 * Creates click attribution, selects eligible destination, issues https redirect.
 */
export async function GET(request: Request, { params }: Params) {
  const { slug } = await params;
  const url = new URL(request.url);
  const result = await resolvePublicRedirect({
    slug,
    searchParams: url.searchParams,
    userAgent: request.headers.get('user-agent'),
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
