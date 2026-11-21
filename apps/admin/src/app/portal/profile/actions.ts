'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requirePortalAction } from '@/lib/affiliate-portal/portal-action-auth';
import { changeAffiliatePassword, updateAffiliateProfile } from '@/lib/affiliate-portal/portal-service';

/**
 * Same as PUT /api/affiliate/profile without new_password: affiliate.profile.update_self,
 * then updateAffiliateProfile(session, { display_name }). Only display_name is sent;
 * the shared validator rejects any read-only field.
 */
export async function updateDisplayNameAction(formData: FormData) {
  const profile = await requirePortalAction('affiliate.profile.update_self', '/portal/profile', (message) =>
    `/portal/profile?form=profile&error=${encodeURIComponent(message)}`,
  );
  const result = await updateAffiliateProfile(profile, { display_name: String(formData.get('display_name') ?? '') });
  if (!result.ok) {
    redirect(`/portal/profile?form=profile&error=${encodeURIComponent(result.error)}`);
  }
  revalidatePath('/portal', 'layout');
  redirect('/portal/profile?saved=profile');
}

/**
 * Same as PUT /api/affiliate/profile with new_password: affiliate.profile.update_self,
 * then changeAffiliatePassword({ current_password, new_password }). Passwords are never
 * echoed back; only the service's error message travels in the URL.
 */
export async function changePasswordAction(formData: FormData) {
  await requirePortalAction('affiliate.profile.update_self', '/portal/profile', (message) =>
    `/portal/profile?form=password&error=${encodeURIComponent(message)}#password`,
  );
  const result = await changeAffiliatePassword({
    current_password: String(formData.get('current_password') ?? ''),
    new_password: String(formData.get('new_password') ?? ''),
  });
  if (!result.ok) {
    redirect(`/portal/profile?form=password&error=${encodeURIComponent(result.error)}#password`);
  }
  redirect('/portal/profile?saved=password#password');
}
