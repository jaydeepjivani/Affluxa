import { createClient } from '@/lib/supabase/server';
import type { AppRole } from '@affluxa/shared';

export type SessionProfile = {
  id: string;
  email: string | null;
  role: AppRole;
  affiliate_id: string | null;
  display_name: string | null;
  is_active: boolean;
};

export async function requireAdminSession(): Promise<SessionProfile> {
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
    .is('deleted_at', null)
    .maybeSingle();

  if (profileError || !profile) {
    throw new Error('PROFILE_REQUIRED');
  }

  if (!profile.is_active) {
    throw new Error('INACTIVE');
  }

  if (profile.role !== 'admin' && profile.role !== 'super_admin') {
    throw new Error('FORBIDDEN');
  }

  return profile as SessionProfile;
}
