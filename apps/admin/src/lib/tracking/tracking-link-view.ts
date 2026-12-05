import { buildTrackingLink } from '@affluxa/shared';

/** Pure helpers for the /tracking-links screens (safe for client components). */

export const LOCKED_PARAMS = ['affiliate_id', 'campaign_id', 'click_id'] as const;
export const OPTIONAL_PARAMS = ['sub1', 'sub2', 'sub3', 'sub4', 'sub5', 'source'] as const;
export type OptionalParam = (typeof OPTIONAL_PARAMS)[number];

const CLICK_PLACEHOLDER = 'clk_preview_auto';

export function hostAndPath(url: string): { host: string; path: string } {
  try {
    const parsed = new URL(url);
    return { host: parsed.host, path: parsed.pathname === '/' ? '' : parsed.pathname };
  } catch {
    return { host: url, path: '' };
  }
}

/** "sub1=fb", "source=meta" … for the optional params a link was generated with. */
export function linkTags(params: Record<string, string> | null | undefined): string[] {
  if (!params) return [];
  return OPTIONAL_PARAMS.filter((key) => params[key]).map((key) => `${key}=${params[key]}`);
}

export type PreviewPart = { key: string; value: string; locked: boolean; auto: boolean };

export type TrackingPreview =
  | { ok: false; empty: boolean; error: string | null }
  | { ok: true; base: string; parts: PreviewPart[]; hash: string; overwritten: string[] };

/**
 * What the server will generate, using the same buildTrackingLink: locked identity
 * params are marked, the click ID is shown as auto-generated, and values already in
 * the base URL that will be overwritten are reported.
 */
export function previewTrackingLink(input: {
  base_url: string;
  affiliate_id: string;
  campaign_id: string;
  affiliate_code?: string | null;
  campaign_code?: string | null;
} & Partial<Record<OptionalParam, string>>): TrackingPreview {
  const base = input.base_url.trim();
  if (!base || !input.affiliate_id.trim() || !input.campaign_id.trim()) {
    return { ok: false, empty: true, error: null };
  }
  const built = buildTrackingLink({ ...input, base_url: base, click_id: CLICK_PLACEHOLDER });
  if (!built.ok) return { ok: false, empty: false, error: built.error };

  const url = new URL(built.value.url);
  let overwritten: string[] = [];
  try {
    const original = new URL(base);
    overwritten = LOCKED_PARAMS.filter((key) => original.searchParams.has(key));
  } catch {
    overwritten = [];
  }
  const parts: PreviewPart[] = [...url.searchParams.entries()].map(([key, value]) => ({
    key,
    value: key === 'click_id' ? 'auto-generated' : value,
    locked: (LOCKED_PARAMS as readonly string[]).includes(key),
    auto: key === 'click_id',
  }));
  return { ok: true, base: `${url.origin}${url.pathname}`, parts, hash: url.hash, overwritten };
}

/** Client-side check before submit, using the server's own builder (blocks nothing it would accept). */
export function trackingInputError(input: { base_url: string; affiliate_id: string; campaign_id: string }): string | null {
  const built = buildTrackingLink({ ...input, click_id: CLICK_PLACEHOLDER });
  return built.ok ? null : built.error;
}
