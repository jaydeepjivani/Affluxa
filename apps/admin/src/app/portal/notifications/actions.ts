'use server';

import { redirect } from 'next/navigation';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import { updateAffiliateNotificationSettings } from '@/lib/affiliate-portal/portal-service';
import { portalNotificationPayload } from '@/lib/affiliate-portal/notifications-view';

const PATH = '/portal/notifications';

/** PUT /api/affiliate/notifications equivalent. The affiliate comes from the session only. */
export async function updatePortalNotificationsAction(formData: FormData) {
  let profile;
  try {
    profile = await requireAffiliatePermission('affiliate.notifications.manage_self');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    if (message === 'UNAUTHENTICATED') redirect(`/login?next=${encodeURIComponent(PATH)}`);
    redirect(`${PATH}?error=${encodeURIComponent(message)}`);
  }

  const result = await updateAffiliateNotificationSettings(profile.affiliate_id, portalNotificationPayload(formData));
  if (!result.ok) redirect(`${PATH}?error=${encodeURIComponent(result.error)}`);
  redirect(`${PATH}?saved=1`);
}
