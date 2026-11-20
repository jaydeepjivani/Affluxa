'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { generateTrackingLink, listTrackingLinks } from '@/lib/tracking/tracking-link-service';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { linkTags } from '@/lib/tracking/tracking-link-view';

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

export type PairLinksResult = {
  ok: boolean;
  count: number;
  items: Array<{ id: string; click_id: string; url: string; created: string; tags: string[] }>;
};

/**
 * Links already generated for one affiliate/campaign pair (newest first, up to 5),
 * queried by pair so older links are found too. Read-only; same permission as the page.
 */
export async function loadPairLinksAction(affiliateId: string, campaignId: string): Promise<PairLinksResult> {
  try {
    await requirePermission('leads.manage');
  } catch {
    return { ok: false, count: 0, items: [] };
  }
  const result = await listTrackingLinks({ affiliate_id: affiliateId, campaign_id: campaignId });
  if (!result.ok) return { ok: false, count: 0, items: [] };
  const { timezone } = await loadAdminLocale();
  return {
    ok: true,
    count: result.value.length,
    items: result.value.slice(0, 5).map((link) => ({
      id: link.id,
      click_id: link.click_id,
      url: link.generated_url,
      created: formatAffiliateDateTime(link.created_at, timezone),
      tags: linkTags(link.params),
    })),
  };
}
