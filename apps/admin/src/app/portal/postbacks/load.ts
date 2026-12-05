import type { Permission } from '@affluxa/shared';
import { visibleCampaignIds } from '@/lib/campaigns/campaign-host-scope';
import { requirePortalPage } from '@/lib/affiliate-portal/portal-page';
import { listAffiliateOwnLinks } from '@/lib/affiliate-portal/portal-service';
import { firstName, greetingFor } from '@/lib/format';

export type PostbacksShell = {
  user: { name: string; email?: string | null };
  company: { name: string; detail?: string };
  brand: string;
  /** Topbar text: the greeting on the list, "Postbacks / …" on the sub-screens. */
  greeting: string;
};

export type PostbackCampaign = { id: string; name: string };

/**
 * Auth + the bits every postbacks screen needs: the shell props and the affiliate's active
 * campaign assignments (campaign picker, scope names, sidebar count).
 */
export async function loadPostbacksPage(permission: Permission, path: string, crumb?: string) {
  const ctx = await requirePortalPage(permission, path);
  const links = await listAffiliateOwnLinks(ctx.profile.affiliate_id).catch(() => null);
  const assigned: PostbackCampaign[] =
    links && links.ok ? links.value.campaigns.map((c) => ({ id: c.campaign_id, name: c.campaign_name })) : [];
  const visible = await visibleCampaignIds(assigned.map((campaign) => campaign.id));
  const campaigns = visible === 'all' ? assigned : assigned.filter((campaign) => visible.has(campaign.id));
  const shell: PostbacksShell = {
    user: ctx.user,
    company: {
      name: ctx.company.name,
      detail: `${campaigns.length} active campaign${campaigns.length === 1 ? '' : 's'} · ${ctx.currency}`,
    },
    brand: ctx.brand,
    greeting: crumb ? `Postbacks / ${crumb}` : `${greetingFor(ctx.timezone)}, ${firstName(ctx.user.name)}`,
  };
  return { ctx, affiliateId: ctx.profile.affiliate_id, timezone: ctx.timezone, campaigns, shell };
}
