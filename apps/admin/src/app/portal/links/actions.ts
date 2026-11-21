'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import { generateAffiliateTrackingLink } from '@/lib/affiliate-portal/portal-service';
import { sessionErrorText, toLinkVariant, type GenerateLinkState } from '@/lib/affiliate-portal/links-view';

const optional = (formData: FormData, key: string) => String(formData.get(key) ?? '') || null;

/**
 * Same as POST /api/affiliate/links: 'affiliate.links.generate', then the service, which
 * locks affiliate_id to the session, requires an active assignment for campaign_id and
 * uses the campaign's own base URL (client base URLs are never sent).
 */
export async function generatePortalLinkAction(_prev: GenerateLinkState, formData: FormData): Promise<GenerateLinkState> {
  let profile;
  try {
    profile = await requireAffiliatePermission('affiliate.links.generate');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    if (message === 'UNAUTHENTICATED') redirect(`/login?next=${encodeURIComponent('/portal/links')}`);
    return { status: 'error', error: sessionErrorText(message) };
  }

  const payload = {
    campaign_id: String(formData.get('campaign_id') ?? ''),
    sub1: optional(formData, 'sub1'),
    sub2: optional(formData, 'sub2'),
    sub3: optional(formData, 'sub3'),
    sub4: optional(formData, 'sub4'),
    sub5: optional(formData, 'sub5'),
    source: optional(formData, 'source'),
  };

  const result = await generateAffiliateTrackingLink(profile.affiliate_id, profile.id, payload);
  if (!result.ok) return { status: 'error', error: result.error };

  const link = toLinkVariant(result.value);
  revalidatePath('/portal/links');
  if (!link) return { status: 'error', error: 'The link was created but could not be shown. Refresh the page to see it.' };
  return { status: 'ok', link: { id: link.id, url: link.url, click_id: link.click_id, tags: link.tags } };
}
