import {
  TRACKING_MACRO_GUIDANCE,
  buildAffiliateRotatorLink,
  partnerRotatorPath,
  type AffiliateCampaignLink,
  type AffiliateOwnLinks,
  type AffiliateRotatorLink,
} from '@affluxa/shared';

export type OwnLinkCampaign = { id: string; name: string; status: string; tracking_host?: string | null; short_code?: string | null };
export type OwnLinkRotator = { id: string; name: string; slug: string; campaign_id: string; short_code?: string | null };

/**
 * Links an affiliate may copy. Rotator URLs carry the real affiliate and campaign
 * ids plus `{sub1}`–`{sub3}` placeholders. A campaign with no active rotator is
 * still listed so the portal is not empty, but it has no tracking URL yet.
 */
export function assembleAffiliateOwnLinks(input: {
  origin: string;
  affiliateId: string;
  affiliateCode?: string | null;
  campaigns: OwnLinkCampaign[];
  rotators: OwnLinkRotator[];
}): AffiliateOwnLinks {
  const origin = input.origin.replace(/\/$/, '');
  const names = new Map(input.campaigns.map((campaign) => [campaign.id, campaign.name]));
  const rotatorUrlByCampaign = new Map<string, string>();
  const rotators: AffiliateRotatorLink[] = [];

  for (const rotator of input.rotators) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(rotator.slug)) continue;
    const campaignName = names.get(rotator.campaign_id) ?? rotator.campaign_id;
    const host = input.campaigns.find((campaign) => campaign.id === rotator.campaign_id)?.tracking_host;
    const base = host ? `https://${host}` : origin;
    const campaignCode = input.campaigns.find((campaign) => campaign.id === rotator.campaign_id)?.short_code;
    const built = base
      ? buildAffiliateRotatorLink({
          public_base_url: base,
          session_affiliate_id: input.affiliateId,
          affiliate_code: input.affiliateCode,
          rotator_id: rotator.id,
          rotator_name: rotator.name,
          rotator_slug: rotator.slug,
          campaign_id: rotator.campaign_id,
          campaign_code: campaignCode,
          campaign_name: campaignName,
        })
      : null;
    const link: AffiliateRotatorLink | null = built
      ? built.ok
        ? built.value
        : null
      : {
          kind: 'rotator',
          rotator_id: rotator.id,
          rotator_name: rotator.name,
          rotator_slug: rotator.slug,
          campaign_id: rotator.campaign_id,
          campaign_name: campaignName,
          public_url: partnerRotatorPath(rotator.slug, input.affiliateId, rotator.campaign_id, input.affiliateCode, campaignCode),
        };
    if (!link) continue;
    rotators.push(link);
    if (!rotatorUrlByCampaign.has(rotator.campaign_id)) {
      rotatorUrlByCampaign.set(rotator.campaign_id, link.public_url);
    }
  }

  return {
    campaigns: input.campaigns
      .filter((campaign) => campaign.status === 'active')
      .map((campaign) => campaignLink(campaign, rotatorUrlByCampaign.get(campaign.id) ?? '')),
    rotators,
  };
}

function campaignLink(campaign: OwnLinkCampaign, trackingUrl: string): AffiliateCampaignLink {
  return {
    kind: 'campaign',
    campaign_id: campaign.id,
    campaign_name: campaign.name,
    campaign_status: campaign.status,
    assignment_status: 'active',
    tracking_url: trackingUrl,
    click_id: '',
    macros_guidance: [...TRACKING_MACRO_GUIDANCE],
  };
}

/** Prefer the campaign's assigned tracking host. An empty lookup leaves an existing host alone. */
export function applyCampaignTrackingHosts<T extends { id: string; tracking_host?: string | null }>(
  campaigns: T[],
  hosts: Record<string, string>,
): T[] {
  return campaigns.map((campaign) => ({
    ...campaign,
    tracking_host: hosts[campaign.id] || campaign.tracking_host || null,
  }));
}

export function affiliateLinkOrigin(env: Record<string, string | undefined> = process.env): string {
  return (env.AFFLUXA_PUBLIC_APP_URL?.trim() || env.NEXT_PUBLIC_APP_URL?.trim() || '').replace(/\/$/, '');
}

/** Public site origin. Env wins; otherwise the request host, so copied links are absolute. */
export async function resolveAffiliateLinkOrigin(env: Record<string, string | undefined> = process.env): Promise<string> {
  const configured = affiliateLinkOrigin(env);
  if (configured) return configured;
  try {
    const { headers } = await import('next/headers');
    const h = await headers();
    const host = h.get('x-forwarded-host') ?? h.get('host');
    if (!host) return '';
    const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
    return `${proto}://${host}`;
  } catch {
    return '';
  }
}

/** Live Supabase reads are skipped in unit tests so the in-memory portal store stays deterministic. */
export function shouldLoadLiveAffiliateLinks(env: Record<string, string | undefined> = process.env): boolean {
  if (env.AFFLUXA_FORCE_MEMORY_STORES === '1') return false;
  if (env.VITEST === 'true' && env.AFFLUXA_LIVE_STORE_TESTS !== '1') return false;
  return Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}
