import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadRegisteredTrackingHosts, resetRegisteredTrackingHostCache } from './registered-hosts';

describe('registered tracking hosts', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetRegisteredTrackingHostCache();
  });

  it('returns hostnames from the tracking domain table', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify([{ hostname: 'go.brand.com' }]), { status: 200 })),
    );
    await expect(
      loadRegisteredTrackingHosts({
        NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'service-role',
      }),
    ).resolves.toEqual(['go.brand.com']);
  });

  it('fails open when the lookup cannot run', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 500 })));
    await expect(
      loadRegisteredTrackingHosts({
        NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'service-role',
      }),
    ).resolves.toEqual([]);
    await expect(loadRegisteredTrackingHosts({})).resolves.toEqual([]);
  });
});