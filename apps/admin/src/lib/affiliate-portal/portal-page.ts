import { redirect } from 'next/navigation';
import type { Permission } from '@affluxa/shared';
import { requireAffiliatePermission, type AffiliateSessionProfile } from '@/lib/auth/affiliate-session';
import { currentUserKind } from '@/lib/auth/current-home';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { getAffiliatePortalStore } from './portal-runtime-store';

export type PortalContext = {
  profile: AffiliateSessionProfile;
  user: { name: string; email: string | null };
  company: { id: string; name: string; status: string | null };
  brand: string;
  timezone: string;
  currency: string;
};

/**
 * Guard for /portal pages: the same affiliate session + permission the /api/affiliate
 * routes use. Signed-out users go to the shared login (with `next`), admins to their console,
 * inactive / unbound accounts to the login with an explanation.
 */
export async function requirePortalPage(permission: Permission, path: string): Promise<PortalContext> {
  let profile: AffiliateSessionProfile;
  try {
    profile = await requireAffiliatePermission(permission);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED') redirect(`/login?next=${encodeURIComponent(path)}`);
    if (message === 'INACTIVE') redirect('/login?error=inactive');
    if (message === 'PROFILE_REQUIRED') redirect('/login?error=profile_required');
    const { kind } = await currentUserKind();
    if (kind === 'admin') redirect('/dashboard');
    redirect('/login?error=forbidden');
  }

  const store = getAffiliatePortalStore();
  const company = store.companies.get(profile.affiliate_id);
  const locale = await loadAdminLocale();
  return {
    profile,
    user: { name: profile.display_name || profile.email || 'Partner', email: profile.email },
    company: { id: profile.affiliate_id, name: company?.name ?? 'Your company', status: company?.status ?? null },
    brand: locale.brand,
    timezone: store.timezone || locale.timezone,
    currency: store.currency || 'EUR',
  };
}
