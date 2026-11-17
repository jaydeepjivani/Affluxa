import { createClient } from '@supabase/supabase-js';
import { getServiceRoleKey, getSupabasePublicEnv } from './env';

/** Server-only Supabase client with service role. Never import from client components. */
export function createServiceClient() {
  const { url } = getSupabasePublicEnv();
  const serviceRoleKey = getServiceRoleKey();
  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
