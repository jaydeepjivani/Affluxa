import { redirect } from 'next/navigation';
import type { Permission } from '@affluxa/shared';
import { requireAffiliatePermission, type AffiliateSessionProfile } from '@/lib/auth/affiliate-session';

const MESSAGES: Record<string, string> = {
  INACTIVE: 'Your account or company is inactive. Contact your account manager.',
  FORBIDDEN: 'Your account isn’t allowed to do this.',
  PROFILE_REQUIRED: 'Your account isn’t linked to a company yet.',
};

/**
 * Session + permission check for portal server actions (public POST endpoints). Signed-out
 * users go to the login (returning to `page`); other auth errors redirect to `errorHref` with
 * a readable message instead of throwing a 500.
 */
export async function requirePortalAction(
  permission: Permission,
  page: string,
  errorHref: (message: string) => string,
): Promise<AffiliateSessionProfile> {
  try {
    return await requireAffiliatePermission(permission);
  } catch (error) {
    const code = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (code === 'UNAUTHENTICATED') redirect(`/login?next=${encodeURIComponent(page)}`);
    redirect(errorHref(MESSAGES[code] ?? 'Your session couldn’t be verified. Sign in again.'));
  }
}
