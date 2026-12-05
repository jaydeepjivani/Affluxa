import { CANONICAL_TRACKING_PARAMS } from './campaign-parameters';
import { publicTrackingRef } from './short-codes';

export type TrackingLinkInput = {
  base_url: string;
  affiliate_id: string;
  campaign_id: string;
  click_id?: string | null;
  sub1?: string | null;
  sub2?: string | null;
  sub3?: string | null;
  sub4?: string | null;
  sub5?: string | null;
  source?: string | null;
  extra?: Record<string, string>;
  /** 9-digit public codes. When set, the URL uses these instead of the UUIDs. */
  affiliate_code?: string | null;
  campaign_code?: string | null;
};

export type TrackingLinkResult = {
  url: string;
  params: Record<string, string>;
  click_id: string;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function normalizeOptional(value: unknown): string | null {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed.slice(0, 200) : null;
}

/** Generate a stable-looking click id (clk_<hex>). */
export function generateClickId(randomBytes?: () => Uint8Array): string {
  const bytes =
    randomBytes?.() ??
    (typeof crypto !== 'undefined' && 'getRandomValues' in crypto
      ? crypto.getRandomValues(new Uint8Array(12))
      : Uint8Array.from({ length: 12 }, () => Math.floor(Math.random() * 256)));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `clk_${hex}`;
}

/**
 * Build an affiliate tracking URL. Affiliate and campaign IDs must come from
 * authorized server context — never trust client-supplied affiliate identity.
 */
export function buildTrackingLink(
  input: TrackingLinkInput,
): { ok: true; value: TrackingLinkResult } | { ok: false; error: string } {
  const base = String(input.base_url ?? '').trim();
  if (!base) return { ok: false, error: 'base_url is required.' };

  let url: URL;
  try {
    url = new URL(base);
  } catch {
    return { ok: false, error: 'base_url must be a valid absolute URL.' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { ok: false, error: 'base_url must use http or https.' };
  }

  const affiliate_id = String(input.affiliate_id ?? '').trim();
  const campaign_id = String(input.campaign_id ?? '').trim();
  if (!isUuid(affiliate_id)) {
    return { ok: false, error: 'affiliate_id must be a valid UUID.' };
  }
  if (!isUuid(campaign_id)) {
    return { ok: false, error: 'campaign_id must be a valid UUID.' };
  }

  const click_id = normalizeOptional(input.click_id) ?? generateClickId();
  const affiliateRef = publicTrackingRef(affiliate_id, input.affiliate_code);
  const campaignRef = publicTrackingRef(campaign_id, input.campaign_code);
  const params: Record<string, string> = {
    affiliate_id: affiliateRef,
    campaign_id: campaignRef,
    click_id,
  };

  const optionalKeys = ['sub1', 'sub2', 'sub3', 'sub4', 'sub5', 'source'] as const;
  for (const key of optionalKeys) {
    const value = normalizeOptional(input[key]);
    if (value) params[key] = value;
  }

  if (input.extra && typeof input.extra === 'object') {
    for (const [key, value] of Object.entries(input.extra)) {
      const normalizedKey = key.trim().toLowerCase();
      if (!normalizedKey) continue;
      if (
        normalizedKey === 'affiliate_id' ||
        normalizedKey === 'campaign_id' ||
        normalizedKey === 'click_id'
      ) {
        // Attribution identity is locked; ignore tamper attempts.
        continue;
      }
      const normalizedValue = normalizeOptional(value);
      if (normalizedValue) params[normalizedKey] = normalizedValue;
    }
  }

  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  // Ensure locked identity cannot be overridden by pre-existing query params
  // that somehow survived (URLSearchParams.set already overwrites).
  url.searchParams.set('affiliate_id', affiliateRef);
  url.searchParams.set('campaign_id', campaignRef);
  url.searchParams.set('click_id', click_id);

  return {
    ok: true,
    value: {
      url: url.toString(),
      params,
      click_id,
    },
  };
}

/**
 * Detect whether a candidate URL's affiliate_id differs from the authorized one.
 * Used to prove tamper resistance in tests and server checks.
 */
export function trackingLinkAffiliateMatches(
  urlString: string,
  authorizedAffiliateId: string,
  authorizedAffiliateCode?: string | null,
): boolean {
  try {
    const url = new URL(urlString);
    const param = url.searchParams.get('affiliate_id');
    return param === publicTrackingRef(authorizedAffiliateId, authorizedAffiliateCode);
  } catch {
    return false;
  }
}

export const TRACKING_LINK_CANONICAL_PARAMS = CANONICAL_TRACKING_PARAMS;
