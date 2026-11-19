'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { generateTrackingLink } from '@/lib/tracking/tracking-link-service';

export async function createTrackingLinkAction(formData: FormData) {
  let profile;
  try {
    profile = await requirePermission('leads.manage');
  } catch {
    redirect('/login');
  }

  const payload = {
    base_url: String(formData.get('base_url') ?? ''),
    affiliate_id: String(formData.get('affiliate_id') ?? ''),
    campaign_id: String(formData.get('campaign_id') ?? ''),
    sub1: String(formData.get('sub1') ?? '') || null,
    sub2: String(formData.get('sub2') ?? '') || null,
    sub3: String(formData.get('sub3') ?? '') || null,
    sub4: String(formData.get('sub4') ?? '') || null,
    sub5: String(formData.get('sub5') ?? '') || null,
    source: String(formData.get('source') ?? '') || null,
  };

  const result = await generateTrackingLink(payload, profile.id);
  if (!result.ok) {
    redirect(`/tracking-links/new?error=${encodeURIComponent(result.error)}`);
  }
  redirect(
    `/tracking-links?saved=1&click_id=${encodeURIComponent(result.value.click_id)}`,
  );
}
