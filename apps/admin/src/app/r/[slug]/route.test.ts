import { describe, expect, it } from 'vitest';
import { TRACKING_PROBE_SLUG } from '@affluxa/shared';
import { issueLinkTestToken } from '@/lib/link-test/link-test-token';
import { GET } from './route';

function call(url: string, slug: string, headers?: HeadersInit) {
  return GET(new Request(url, { headers }), { params: Promise.resolve({ slug }) });
}

describe('public tracking route during a link test', () => {
  it('arms only with a signed token and then returns the landing URL without a redirect', async () => {
    const blocked = await call(`https://go.example/r/${TRACKING_PROBE_SLUG}?arm=1`, TRACKING_PROBE_SLUG);
    expect(blocked.status).toBe(404);

    const token = issueLinkTestToken('https://admin.example');
    const armed = await call(
      `https://go.example/r/${TRACKING_PROBE_SLUG}?arm=1&token=${encodeURIComponent(token)}`,
      TRACKING_PROBE_SLUG,
    );
    expect(armed.status).toBe(200);
    const cookie = armed.headers.get('set-cookie')?.split(';')[0] ?? '';
    expect(cookie.startsWith('affluxa_link_test=')).toBe(true);

    const captured = await call('http://localhost:3000/r/roof?sub1=nw_clk', 'roof', {
      cookie,
      'x-forwarded-host': 'go.example',
      'x-forwarded-proto': 'https',
    });
    expect(captured.status).toBe(200);
    expect(captured.headers.get('location')).toBeNull();
    expect(await captured.text()).toContain('https://go.example/r/roof?sub1=nw_clk');
    expect(captured.headers.get('set-cookie')).toContain('Max-Age=0');
  });
});
