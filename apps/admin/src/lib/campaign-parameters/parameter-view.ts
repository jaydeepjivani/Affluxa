import { CANONICAL_TRACKING_PARAMS } from '@affluxa/shared';

/** Pure helpers for the /campaign-parameters pages. */

export type PreviewMapping = {
  source_key: string;
  destination_param: string;
  macro_template: string | null;
  landing_page_id: string | null;
  is_required: boolean;
  sort_order: number;
};

/** Values used to illustrate a click in the preview (not real data). */
export const SAMPLE_CLICK: Record<string, string> = {
  click_id: 'c_8f2a91',
  affiliate_id: 'aff_1042',
  campaign_id: 'cmp_77',
  sub1: 'fb',
  sub2: 'spring',
  source: 'facebook',
};

function expand(template: string, click: Record<string, string>): string {
  return template.replace(/\{([a-z0-9_]+)\}/gi, (_, key: string) => click[key.toLowerCase()] ?? '');
}

export function isCanonicalKey(key: string): boolean {
  return (CANONICAL_TRACKING_PARAMS as readonly string[]).includes(key);
}

/**
 * Query parameters a sample click would get on a landing page: mappings for all
 * pages plus those scoped to `landingPageId`, in sort order. Template placeholders
 * expand from the sample click; without a template the source value is used.
 */
export function buildPreview(
  baseUrl: string,
  landingPageId: string | null,
  mappings: PreviewMapping[],
  click: Record<string, string> = SAMPLE_CLICK,
): { base: string; parts: Array<{ key: string; value: string }>; warnings: string[] } {
  const applicable = mappings
    .filter((mapping) => !mapping.landing_page_id || mapping.landing_page_id === landingPageId)
    .sort((a, b) => a.sort_order - b.sort_order);
  const parts = applicable.map((mapping) => ({
    key: mapping.destination_param,
    value: encodeURIComponent(mapping.macro_template ? expand(mapping.macro_template, click) : click[mapping.source_key] ?? ''),
  }));
  const warnings: string[] = [];
  if (!applicable.some((mapping) => mapping.source_key === 'click_id')) {
    warnings.push('No mapping uses click_id — postbacks need it to attribute conversions.');
  }
  const seen = new Set<string>();
  for (const part of parts) {
    if (seen.has(part.key)) warnings.push(`Destination param "${part.key}" is set more than once.`);
    seen.add(part.key);
  }
  const missingRequired = applicable.filter((mapping) => mapping.is_required && !parts.find((p) => p.key === mapping.destination_param)?.value);
  for (const mapping of missingRequired) {
    warnings.push(`Required "${mapping.destination_param}" would be empty for this sample click.`);
  }
  return { base: baseUrl, parts, warnings };
}
