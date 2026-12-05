import { createClient } from '@/lib/supabase/server';
import { readVerifiedUser } from './verified-user';
import { getAffiliatePortalStore } from '@/lib/affiliate-portal/portal-runtime-store';
import { roleKind, type HomeRole } from './home-route';

/**
 * Role of the signed-in user for routing (admin / affiliate), or null when signed out,
 * inactive or without a usable profile. Read-only; never throws.
 */
export async function currentUserKind(): Promise<{ signedIn: boolean; kind: HomeRole }> {
  try {
    const supabase = await createClient();
    const user = await readVerifiedUser(supabase);
    if (!user) return { signedIn: false, kind: null };
    const { data: profile } = await supabase.from('profiles').select('role, is_active, affiliate_id').eq('id', user.id).maybeSingle();
    if (profile) {
      if (!profile.is_active) return { signedIn: true, kind: null };
      const kind = roleKind(profile.role as string);
      if (kind === 'affiliate' && !profile.affiliate_id) return { signedIn: true, kind: null };
      return { signedIn: true, kind };
    }
    // Local/CI runtime store fallback (same as the affiliate session).
    const cached = getAffiliatePortalStore().profiles.get(user.id);
    if (cached && cached.is_active) return { signedIn: true, kind: roleKind(cached.role) };
    return { signedIn: true, kind: null };
  } catch {
    return { signedIn: false, kind: null };
  }
}
