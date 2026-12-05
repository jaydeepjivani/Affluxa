import { createClient as createSupabaseJsClient } from '@supabase/supabase-js';
import {
  assertServerPermission,
  type Permission,
} from '@affluxa/shared';
import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { getSupabasePublicEnv } from '@/lib/supabase/env';
import type { SessionProfile } from './session';
import { readVerifiedUser } from './verified-user';
import { getAffiliatePortalStore } from '@/lib/affiliate-portal/portal-runtime-store';

export type AffiliateSessionProfile = SessionProfile & {
  role: 'affiliate';
  affiliate_id: string;
};

async function readBearerToken(): Promise<string | null> {
  const headerStore = await headers();
  const raw = headerStore.get('authorization') ?? headerStore.get('Authorization');
  if (!raw) return null;
  const match = raw.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

async function loadProfile(
  userId: string,
  email: string | null,
): Promise<AffiliateSessionProfile> {
  // Prefer live Supabase profile; fall back to portal runtime store for CI.
  try {
    const supabase = await createClient();
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, email, role, affiliate_id, display_name, is_active')
      .eq('id', userId)
      .maybeSingle();

    if (!profileError && profile) {
      return assertActiveAffiliate({
        ...(profile as SessionProfile),
        company_name: null,
        permissions: [],
        grants: [],
      });
    }
  } catch {
    // missing env / no DB — use runtime store
  }

  const store = getAffiliatePortalStore();
  const cached = store.profiles.get(userId);
  if (!cached) {
    throw new Error('PROFILE_REQUIRED');
  }
  return assertActiveAffiliate({
    id: cached.id,
    email: cached.email ?? email,
    role: cached.role,
    affiliate_id: cached.affiliate_id,
    display_name: cached.display_name,
    company_name: null,
    is_active: cached.is_active,
    permissions: [],
    grants: [],
  });
}

function assertActiveAffiliate(profile: SessionProfile): AffiliateSessionProfile {
  if (!profile.is_active) {
    throw new Error('INACTIVE');
  }
  if (profile.role !== 'affiliate' || !profile.affiliate_id) {
    throw new Error('FORBIDDEN');
  }

  // F10: suspended/inactive companies cannot use the portal.
  const store = getAffiliatePortalStore();
  const company = store.companies.get(profile.affiliate_id);
  if (company && company.status !== 'active') {
    throw new Error('INACTIVE');
  }

  return profile as AffiliateSessionProfile;
}

/**
 * Require an active affiliate session with company binding.
 * Supports cookie sessions and Expo `Authorization: Bearer <access_token>` (F7).
 */
export async function requireAffiliateSession(): Promise<AffiliateSessionProfile> {
  const bearer = await readBearerToken();

  if (bearer) {
    try {
      const { url, anonKey } = getSupabasePublicEnv();
      const supabase = createSupabaseJsClient(url, anonKey, {
        global: { headers: { Authorization: `Bearer ${bearer}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser(bearer);
      if (error || !user) {
        throw new Error('UNAUTHENTICATED');
      }
      return loadProfile(user.id, user.email ?? null);
    } catch (error) {
      if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
        throw error;
      }
      if (
        error instanceof Error &&
        /Missing NEXT_PUBLIC_SUPABASE/.test(error.message)
      ) {
        throw new Error('UNAUTHENTICATED');
      }
      throw error;
    }
  }

  const supabase = await createClient();
  const user = await readVerifiedUser(supabase);

  if (!user) {
    throw new Error('UNAUTHENTICATED');
  }

  return loadProfile(user.id, user.email ?? null);
}

export async function requireAffiliatePermission(
  permission: Permission,
): Promise<AffiliateSessionProfile> {
  const profile = await requireAffiliateSession();
  assertServerPermission(profile.role, permission);
  return profile;
}
