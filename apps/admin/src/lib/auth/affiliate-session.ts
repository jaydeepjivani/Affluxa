import {
  assertServerPermission,
  type Permission,
} from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';
import type { SessionProfile } from './session';

export type AffiliateSessionProfile = SessionProfile & {
  role: 'affiliate';
  affiliate_id: string;
};

/**
 * Require an active affiliate session with company binding.
 * Admin identities are rejected from affiliate BFF routes.
 */
export async function requireAffiliateSession(): Promise<AffiliateSessionProfile> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error('UNAUTHENTICATED');
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, email, role, affiliate_id, display_name, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError || !profile) {
    throw new Error('PROFILE_REQUIRED');
  }

  if (!profile.is_active) {
    throw new Error('INACTIVE');
  }

  if (profile.role !== 'affiliate' || !profile.affiliate_id) {
    throw new Error('FORBIDDEN');
  }

  return profile as AffiliateSessionProfile;
}

export async function requireAffiliatePermission(
  permission: Permission,
): Promise<AffiliateSessionProfile> {
  const profile = await requireAffiliateSession();
  assertServerPermission(profile.role, permission);
  return profile;
}
