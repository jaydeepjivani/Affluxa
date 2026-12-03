/** Hostnames that should only serve `/r`. Fail open when the lookup cannot run. */

const CACHE_MS = 15_000;

let cached: { expires: number; hosts: string[] } | null = null;

export function resetRegisteredTrackingHostCache(): void {
  cached = null;
}

export async function registeredTrackingHosts(
  env: Record<string, string | undefined> = process.env,
): Promise<string[]> {
  const now = Date.now();
  if (cached && cached.expires > now) return cached.hosts;
  const hosts = await loadRegisteredTrackingHosts(env);
  cached = { expires: now + CACHE_MS, hosts };
  return hosts;
}

export async function loadRegisteredTrackingHosts(
  env: Record<string, string | undefined>,
): Promise<string[]> {
  if (env.VITEST === 'true' && env.AFFLUXA_LIVE_STORE_TESTS !== '1') return [];
  if (env.AFFLUXA_FORCE_MEMORY_STORES === '1' && env.AFFLUXA_LIVE_STORE_TESTS !== '1') return [];
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return [];
  try {
    const endpoint = new URL('/rest/v1/tracking_domains', url);
    endpoint.searchParams.set('select', 'hostname');
    endpoint.searchParams.set('deleted_at', 'is.null');
    const response = await fetch(endpoint, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    if (!response.ok) return [];
    const rows = (await response.json()) as { hostname?: unknown }[];
    if (!Array.isArray(rows)) return [];
    return rows.flatMap((row) => (typeof row.hostname === 'string' && row.hostname ? [row.hostname] : []));
  } catch {
    return [];
  }
}
