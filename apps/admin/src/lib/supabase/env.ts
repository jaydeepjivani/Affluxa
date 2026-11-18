export function getSupabasePublicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY',
    );
  }

  return { url, anonKey };
}

export function getServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY (server-only)');
  }
  return key;
}

/** True when URL + service-role are present (live repository path). */
export function hasServiceRoleConfigured(): boolean {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
  // Explicit opt-in for live repository smoke tests (overrides memory force).
  if (process.env.AFFLUXA_LIVE_STORE_TESTS === '1') return configured;
  if (process.env.AFFLUXA_FORCE_MEMORY_STORES === '1') return false;
  // Unit tests inherit Cursor secrets; keep ADR-019 memory unless opted in.
  if (process.env.VITEST === 'true') return false;
  return configured;
}
