/** M05 — Affiliate portal routes, link models, and privacy helpers. */

import { publicTrackingRef } from './short-codes';
import { buildTrackingLink } from './tracking-links';

/** Mirrors packages/ui AFFILIATE_NAV without creating a shared→ui dependency. */
export const AFFILIATE_PORTAL_NAV = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/postbacks', label: 'Postbacks' },
  { href: '/links', label: 'Links' },
  { href: '/notifications', label: 'Notifications' },
  { href: '/invoices', label: 'Invoices' },
  { href: '/profile', label: 'Profile' },
] as const;

export const AFFILIATE_PORTAL_ROUTES = AFFILIATE_PORTAL_NAV.map(
  (item) => item.href,
);

export const AFFILIATE_PROTECTED_ROUTES = [
  ...AFFILIATE_PORTAL_ROUTES,
  '/settings',
] as const;

export type AffiliateLinkKind = 'campaign' | 'rotator';

export type AffiliateCampaignLink = {
  kind: 'campaign';
  campaign_id: string;
  campaign_name: string;
  campaign_status: string;
  assignment_status: 'active';
  tracking_url: string;
  click_id: string;
  macros_guidance: string[];
};

export type AffiliateRotatorLink = {
  kind: 'rotator';
  rotator_id: string;
  rotator_name: string;
  rotator_slug: string;
  campaign_id: string;
  campaign_name: string;
  /** Public redirect URL only — no weights, caps, or destination config. */
  public_url: string;
};

export type AffiliateOwnLinks = {
  campaigns: AffiliateCampaignLink[];
  rotators: AffiliateRotatorLink[];
};

export const TRACKING_MACRO_GUIDANCE = [
  'sub1 / sub2 / sub3 / sub4 / sub5 — optional sub-IDs you control',
  'source — optional traffic source label',
  'click_id — generated per link; do not reuse across unrelated clicks',
  'affiliate_id and campaign_id are 9-digit public codes, locked server-side and cannot be retargeted',
] as const;

export function isAffiliatePortalRoute(path: string): boolean {
  const normalized = path.split('?')[0] ?? path;
  return AFFILIATE_PROTECTED_ROUTES.some(
    (route) => normalized === route || normalized.startsWith(`${route}/`),
  );
}

export function assertNoLeadRoutes(routes: readonly { href: string; label: string }[]): boolean {
  return !routes.some(
    (item) => /lead/i.test(item.href) || /lead/i.test(item.label),
  );
}

/**
 * Build a campaign tracking link for the authenticated affiliate.
 * Client-supplied affiliate_id is ignored; session affiliate wins.
 */
export function buildAffiliateCampaignLink(input: {
  base_url: string;
  session_affiliate_id: string;
  campaign_id: string;
  campaign_name: string;
  campaign_status: string;
  sub1?: string | null;
  sub2?: string | null;
  sub3?: string | null;
  sub4?: string | null;
  sub5?: string | null;
  source?: string | null;
  extra?: Record<string, string>;
  affiliate_code?: string | null;
  campaign_code?: string | null;
}): { ok: true; value: AffiliateCampaignLink } | { ok: false; error: string } {
  const built = buildTrackingLink({
    base_url: input.base_url,
    affiliate_id: input.session_affiliate_id,
    campaign_id: input.campaign_id,
    affiliate_code: input.affiliate_code,
    campaign_code: input.campaign_code,
    sub1: input.sub1,
    sub2: input.sub2,
    sub3: input.sub3,
    sub4: input.sub4,
    sub5: input.sub5,
    source: input.source,
    extra: input.extra,
  });
  if (!built.ok) return built;

  return {
    ok: true,
    value: {
      kind: 'campaign',
      campaign_id: input.campaign_id,
      campaign_name: input.campaign_name,
      campaign_status: input.campaign_status,
      assignment_status: 'active',
      tracking_url: built.value.url,
      click_id: built.value.click_id,
      macros_guidance: [...TRACKING_MACRO_GUIDANCE],
    },
  };
}

/**
 * Partner-facing rotator path. Affiliate and campaign ids are real values.
 * subid1–subid3 stay as `{sub1}`–`{sub3}` so the partner's tracker can fill them.
 * click_id is omitted: the redirect mints a new one per visit.
 * Braces are left literal (URLSearchParams would encode them).
 */
export function partnerRotatorPath(
  slug: string,
  affiliateId: string,
  campaignId: string,
  affiliateCode?: string | null,
  campaignCode?: string | null,
): string {
  const affiliateRef = publicTrackingRef(affiliateId, affiliateCode);
  const campaignRef = publicTrackingRef(campaignId, campaignCode);
  return `/r/${slug}?affiliate_id=${affiliateRef}&campaign_id=${campaignRef}&subid1={sub1}&subid2={sub2}&subid3={sub3}`;
}

/**
 * Public rotator link for an assigned campaign. Exposes slug/URL only —
 * never weights, caps, destinations, or admin configuration.
 */
export function buildAffiliateRotatorLink(input: {
  public_base_url: string;
  session_affiliate_id: string;
  rotator_id: string;
  rotator_name: string;
  rotator_slug: string;
  campaign_id: string;
  campaign_name: string;
  affiliate_code?: string | null;
  campaign_code?: string | null;
}): { ok: true; value: AffiliateRotatorLink } | { ok: false; error: string } {
  const base = String(input.public_base_url ?? '').trim().replace(/\/$/, '');
  const slug = String(input.rotator_slug ?? '').trim();
  if (!base) return { ok: false, error: 'public_base_url is required.' };
  if (!slug) return { ok: false, error: 'rotator_slug is required.' };
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return { ok: false, error: 'rotator_slug is invalid.' };
  }

  return {
    ok: true,
    value: {
      kind: 'rotator',
      rotator_id: input.rotator_id,
      rotator_name: input.rotator_name,
      rotator_slug: slug,
      campaign_id: input.campaign_id,
      campaign_name: input.campaign_name,
      public_url: `${base}${partnerRotatorPath(slug, input.session_affiliate_id, input.campaign_id, input.affiliate_code, input.campaign_code)}`,
    },
  };
}

/** Reject payloads that look like lead detail / dynamic field dumps. */
export function rejectLeadDetailPayload(
  body: unknown,
): { ok: true } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: true };
  const record = body as Record<string, unknown>;
  const forbidden = [
    'fields',
    'dynamic_fields',
    'customer',
    'customer',
    'phone',
    'leads',
    'lead',
  ];
  for (const key of forbidden) {
    if (key in record) {
      return {
        ok: false,
        error: `Affiliate portal responses must not include '${key}'.`,
      };
    }
  }
  return { ok: true };
}
