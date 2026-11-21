import { TRACKING_MACRO_GUIDANCE, type AffiliateOwnLinks } from '@affluxa/shared';
import { LOCKED_PARAMS, OPTIONAL_PARAMS, linkTags } from '@/lib/tracking/tracking-link-view';

/** Pure helpers for /portal/links (safe for client components). */

export const linksCopy = {
  title: 'Links',
  description: 'Your assigned campaign and rotator links. Rotator admin configuration is not exposed.',
  copyAction: 'Copy link',
  shareAction: 'Share',
} as const;

/** Sidebar line under the company name, e.g. "3 active campaigns · EUR". */
export function activeCampaignsDetail(count: number, currency: string): string {
  return `${count} active campaign${count === 1 ? '' : 's'} · ${currency}`;
}

function matches(texts: Array<string | null | undefined>, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return texts.some((text) => text?.toLowerCase().includes(q));
}

/** Search campaign and rotator links by campaign / rotator name. */
export function filterOwnLinks(links: AffiliateOwnLinks, query: string): AffiliateOwnLinks {
  return {
    campaigns: links.campaigns.filter((link) => matches([link.campaign_name], query)),
    rotators: links.rotators.filter((link) => matches([link.rotator_name, link.campaign_name, link.rotator_slug], query)),
  };
}

export type UrlPart = { key: string; value: string; locked: boolean };

/** Split a link into "https://host/path" and its query params, marking the locked identity params. */
export function urlParts(url: string): { base: string; parts: UrlPart[] } | null {
  try {
    const parsed = new URL(url);
    return {
      base: `${parsed.origin}${parsed.pathname}`,
      parts: [...parsed.searchParams.entries()].map(([key, value]) => ({
        key,
        value,
        locked: (LOCKED_PARAMS as readonly string[]).includes(key),
      })),
    };
  } catch {
    return null;
  }
}

export type BuilderBase = { base_url: string; affiliate_id: string; campaign_id: string };

/**
 * Preview input for the link builder, derived from the server-built campaign link: the
 * campaign base URL without tracking params, plus the locked ids already in the link. The
 * server ignores any client base URL and uses the campaign's own (F9) — this is display only.
 */
export function builderBase(trackingUrl: string): BuilderBase | null {
  try {
    const url = new URL(trackingUrl);
    const affiliate_id = url.searchParams.get('affiliate_id') ?? '';
    const campaign_id = url.searchParams.get('campaign_id') ?? '';
    if (!affiliate_id || !campaign_id) return null;
    for (const key of [...LOCKED_PARAMS, ...OPTIONAL_PARAMS]) url.searchParams.delete(key);
    return { base_url: url.toString(), affiliate_id, campaign_id };
  } catch {
    return null;
  }
}

export type LinkVariant = {
  id: string;
  campaign_id: string;
  url: string;
  click_id: string;
  tags: string[];
  created_at: string;
};

const str = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

/** Narrow one generated tracking link (service returns `unknown`) to what the portal shows. */
export function toLinkVariant(value: unknown): LinkVariant | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const id = str(row.id);
  const campaign_id = str(row.campaign_id);
  const url = str(row.generated_url);
  const click_id = str(row.click_id);
  if (!id || !campaign_id || !url || !click_id) return null;
  const params = row.params && typeof row.params === 'object' ? (row.params as Record<string, string>) : null;
  return { id, campaign_id, url, click_id, tags: linkTags(params), created_at: str(row.created_at) ?? '' };
}

/** Generated links grouped by campaign, newest first, `limit` per campaign (plus the total). */
export function variantsByCampaign(history: unknown, limit = 5): Record<string, { total: number; items: LinkVariant[] }> {
  const out: Record<string, { total: number; items: LinkVariant[] }> = {};
  if (!Array.isArray(history)) return out;
  const rows = history
    .map(toLinkVariant)
    .filter((row): row is LinkVariant => row !== null)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (const row of rows) {
    const group = (out[row.campaign_id] ??= { total: 0, items: [] });
    group.total += 1;
    if (group.items.length < limit) group.items.push(row);
  }
  return out;
}

/** TRACKING_MACRO_GUIDANCE split into a code term and its description. */
export const MACRO_GUIDE: ReadonlyArray<{ term: string; text: string }> = TRACKING_MACRO_GUIDANCE.map((line) => {
  const [term, ...rest] = line.split(' — ');
  return rest.length ? { term, text: rest.join(' — ') } : { term: '', text: line };
});

export type GenerateLinkState =
  | { status: 'idle' }
  | { status: 'error'; error: string }
  | { status: 'ok'; link: { id: string; url: string; click_id: string; tags: string[] } };

/** Session errors from requireAffiliatePermission, in words (the API returns the code). */
export function sessionErrorText(code: string): string {
  if (code === 'FORBIDDEN') return 'Your account is not allowed to create links.';
  if (code === 'INACTIVE') return 'Your partner account is inactive. Contact your account manager.';
  if (code === 'PROFILE_REQUIRED') return 'Your login is not linked to a partner company yet.';
  if (code === 'UNAUTHENTICATED') return 'Your session has expired. Sign in again.';
  return code;
}
