/** M04.2 — Approved rotator destination macros and URL rendering. */

import { isShortCode, publicTrackingRef } from './short-codes';

export const APPROVED_ROTATOR_MACROS = [
  'affiliate_id',
  'campaign_id',
  'rotator_id',
  'click_id',
  'subid',
  'subid1',
  'subid2',
  'subid3',
  'source',
  'destination_id',
  'landing_page_id',
  'timestamp',
  'affiliate_code',
  'campaign_code',
  'rotator_code',
  'destination_code',
  'landing_page_code',
] as const;

export type ApprovedRotatorMacro = (typeof APPROVED_ROTATOR_MACROS)[number];

export type RotatorMacroContext = {
  affiliate_id?: string | null;
  campaign_id?: string | null;
  rotator_id?: string | null;
  click_id?: string | null;
  subid?: string | null;
  subid1?: string | null;
  subid2?: string | null;
  subid3?: string | null;
  source?: string | null;
  destination_id?: string | null;
  landing_page_id?: string | null;
  timestamp?: string | null;
  /** 9-digit public codes. When set, id macros in the landing URL use these. */
  affiliate_code?: string | null;
  campaign_code?: string | null;
  rotator_code?: string | null;
  destination_code?: string | null;
  landing_page_code?: string | null;
};

const MACRO_TOKEN_RE = /\{([a-z0-9_]+)\}/gi;

export function listMacrosInTemplate(template: string): string[] {
  const found = new Set<string>();
  for (const match of template.matchAll(MACRO_TOKEN_RE)) {
    found.add(match[1].toLowerCase());
  }
  return [...found];
}

export function findUnknownRotatorMacros(template: string): string[] {
  const approved = new Set<string>(APPROVED_ROTATOR_MACROS);
  return listMacrosInTemplate(template).filter((name) => !approved.has(name));
}

/**
 * Validate a macro template or destination query mapping.
 * Unknown macros are rejected (explicit fail-closed policy).
 */
export function validateRotatorMacroTemplate(
  template: string,
): { ok: true } | { ok: false; error: string } {
  const raw = String(template ?? '');
  if (raw.length > 2048) {
    return { ok: false, error: 'macro template must be at most 2048 characters.' };
  }
  const unknown = findUnknownRotatorMacros(raw);
  if (unknown.length > 0) {
    return {
      ok: false,
      error: `unknown macros rejected: ${unknown.join(', ')}`,
    };
  }
  return { ok: true };
}

export function encodeMacroValue(value: string | null | undefined): string {
  return encodeURIComponent(String(value ?? ''));
}

export function renderRotatorMacros(
  template: string,
  context: RotatorMacroContext,
): { ok: true; value: string } | { ok: false; error: string } {
  const validated = validateRotatorMacroTemplate(template);
  if (!validated.ok) return validated;

  const affiliate = publicTrackingRef(context.affiliate_id ?? '', context.affiliate_code);
  const campaign = publicTrackingRef(context.campaign_id ?? '', context.campaign_code);
  const rotator = publicTrackingRef(context.rotator_id ?? '', context.rotator_code);
  const destination = publicTrackingRef(context.destination_id ?? '', context.destination_code);
  const landingPage = publicTrackingRef(context.landing_page_id ?? '', context.landing_page_code);
  const map: Record<ApprovedRotatorMacro, string> = {
    affiliate_id: encodeMacroValue(affiliate),
    campaign_id: encodeMacroValue(campaign),
    rotator_id: encodeMacroValue(rotator),
    click_id: encodeMacroValue(context.click_id),
    subid: encodeMacroValue(context.subid),
    subid1: encodeMacroValue(context.subid1),
    subid2: encodeMacroValue(context.subid2),
    subid3: encodeMacroValue(context.subid3),
    source: encodeMacroValue(context.source),
    destination_id: encodeMacroValue(destination),
    landing_page_id: encodeMacroValue(landingPage),
    timestamp: encodeMacroValue(context.timestamp),
    affiliate_code: encodeMacroValue(context.affiliate_code),
    campaign_code: encodeMacroValue(context.campaign_code),
    rotator_code: encodeMacroValue(context.rotator_code),
    destination_code: encodeMacroValue(context.destination_code),
    landing_page_code: encodeMacroValue(context.landing_page_code),
  };

  let out = template;
  for (const [macro, value] of Object.entries(map)) {
    out = out.split(`{${macro}}`).join(value);
  }
  return { ok: true, value: out };
}

export type DestinationParamMapping = {
  param_key: string;
  macro_template: string;
};

/** A row from an active campaign parameter profile. */
export type CampaignRedirectMapping = {
  destination_param: string;
  source_key: string;
  macro_template?: string | null;
  landing_page_id?: string | null;
  sort_order?: number;
};

/**
 * Values a campaign parameter mapping can read. sub1–sub3 follow the partner
 * sub ids carried on the rotator URL (subid1, subid2, subid3), then subid.
 */
export function trackingValuesForRedirect(context: RotatorMacroContext): Record<string, string> {
  const sub1 = context.subid1 || context.subid || '';
  const affiliate = publicTrackingRef(context.affiliate_id ?? '', context.affiliate_code);
  const campaign = publicTrackingRef(context.campaign_id ?? '', context.campaign_code);
  const rotator = publicTrackingRef(context.rotator_id ?? '', context.rotator_code);
  const destination = publicTrackingRef(context.destination_id ?? '', context.destination_code);
  const landingPage = publicTrackingRef(context.landing_page_id ?? '', context.landing_page_code);
  return {
    click_id: context.click_id ?? '',
    affiliate_id: affiliate,
    campaign_id: campaign,
    source: context.source ?? '',
    subid: context.subid ?? '',
    subid1: context.subid1 ?? '',
    subid2: context.subid2 ?? '',
    subid3: context.subid3 ?? '',
    sub1,
    sub2: context.subid2 ?? '',
    sub3: context.subid3 ?? '',
    rotator_id: rotator,
    destination_id: destination,
    landing_page_id: landingPage,
    timestamp: context.timestamp ?? '',
    affiliate_code: isShortCode(context.affiliate_code) ? String(context.affiliate_code).trim() : '',
    campaign_code: isShortCode(context.campaign_code) ? String(context.campaign_code).trim() : '',
    rotator_code: isShortCode(context.rotator_code) ? String(context.rotator_code).trim() : '',
    destination_code: isShortCode(context.destination_code) ? String(context.destination_code).trim() : '',
    landing_page_code: isShortCode(context.landing_page_code) ? String(context.landing_page_code).trim() : '',
  };
}

/** Buyer and partner token names that mean the same tracking value. */
const MACRO_ALIASES: Record<string, string> = {
  affiliateid: 'affiliate_id',
  aff_id: 'affiliate_id',
  unique_click_id: 'click_id',
  uniqueclickid: 'click_id',
  clickid: 'click_id',
  campaignid: 'campaign_id',
  subid_1: 'sub1',
  sub_1: 'sub1',
  sub_id_1: 'sub1',
  subid1: 'sub1',
  subid_2: 'sub2',
  sub_2: 'sub2',
  subid2: 'sub2',
  subid_3: 'sub3',
  sub_3: 'sub3',
  subid3: 'sub3',
  subid_4: 'sub4',
  subid4: 'sub4',
  subid_5: 'sub5',
  subid5: 'sub5',
};

/** Resolve a macro or source key onto the tracking value map. Undefined when the name is unknown. */
export function trackingMacroValue(key: string, values: Record<string, string>): string | undefined {
  const lower = key.toLowerCase();
  const alias = MACRO_ALIASES[lower] ?? lower;
  if (Object.prototype.hasOwnProperty.call(values, alias)) return values[alias];
  if (Object.prototype.hasOwnProperty.call(values, lower)) return values[lower];
  return undefined;
}

function expandTrackingTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{([a-z0-9_]+)\}/gi, (_, key: string) => trackingMacroValue(key, values) ?? '');
}

/** Replace known macros already written into a landing or destination URL. Unknown tokens stay. */
export function fillDestinationMacros(url: string, values: Record<string, string>): string {
  return url.replace(/\{([a-z0-9_]+)\}/gi, (token, key: string) => {
    const value = trackingMacroValue(key, values);
    return value === undefined ? token : encodeURIComponent(value);
  });
}

function urlHasTrackingQuery(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.search.length > 1 || parsed.hash.includes('?');
  } catch {
    return false;
  }
}

/**
 * Rotator destinations are often saved as the bare landing address. When that
 * address has no query, use the landing page URL so its mapped parameters travel
 * with the click.
 */
export function chooseRedirectBaseUrl(destinationUrl: string, landingPageUrl?: string | null): string {
  const page = String(landingPageUrl ?? '').trim();
  if (!page || urlHasTrackingQuery(destinationUrl)) return destinationUrl;
  let parsed: URL;
  try {
    parsed = new URL(page);
  } catch {
    return destinationUrl;
  }
  if (parsed.protocol !== 'https:') return destinationUrl;
  if (urlHasTrackingQuery(page)) return page;
  try {
    const dest = new URL(destinationUrl);
    if (parsed.hash && !dest.hash && !dest.search) return page;
  } catch {
    return destinationUrl;
  }
  return destinationUrl;
}

/** Query pairs from an active campaign parameter profile for this landing page. */
export function campaignRedirectParams(
  mappings: readonly CampaignRedirectMapping[],
  landingPageId: string | null | undefined,
  values: Record<string, string>,
): Array<{ key: string; value: string }> {
  const applicable = mappings
    .filter((mapping) => !mapping.landing_page_id || mapping.landing_page_id === landingPageId)
    .slice()
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const pairs: Array<{ key: string; value: string }> = [];
  for (const mapping of applicable) {
    const key = String(mapping.destination_param ?? '').trim();
    if (!key || !/^[a-zA-Z0-9_.-]{1,64}$/.test(key)) continue;
    const template = String(mapping.macro_template ?? '').trim();
    const value = template ? expandTrackingTemplate(template, values) : (trackingMacroValue(mapping.source_key, values) ?? '');
    if (!value) continue;
    pairs.push({ key, value });
  }
  return pairs;
}

/**
 * Apply configured destination parameter mappings onto a base https URL.
 * Macro values are URL-encoded; unknown macros fail closed.
 */
export function applyDestinationParamMappings(
  baseUrl: string,
  mappings: DestinationParamMapping[],
  context: RotatorMacroContext,
): { ok: true; value: string } | { ok: false; error: string } {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return { ok: false, error: 'destination base URL is invalid.' };
  }
  if (url.protocol !== 'https:') {
    return { ok: false, error: 'destination base URL must use https.' };
  }

  for (const mapping of mappings) {
    const key = String(mapping.param_key ?? '').trim();
    if (!key) return { ok: false, error: 'param_key is required.' };
    if (!/^[a-zA-Z0-9_.-]{1,64}$/.test(key)) {
      return { ok: false, error: `param_key is invalid: ${key}` };
    }
    const rendered = renderRotatorMacros(mapping.macro_template, context);
    if (!rendered.ok) return rendered;
    // Values are already encodeURIComponent'd inside macros; decode once for
    // URLSearchParams which encodes again, avoiding double-encoding.
    let decoded: string;
    try {
      decoded = decodeURIComponent(rendered.value);
    } catch {
      return {
        ok: false,
        error: `macro template for ${key} produced an invalid percent-encoding.`,
      };
    }
    url.searchParams.set(key, decoded);
  }

  return { ok: true, value: url.toString() };
}

/**
 * Write tracking pairs onto a destination URL.
 * Hash routes (`#/path?s_id=1`) keep existing hash params and receive the new
 * ones there, because that is the query the landing page reads. Other URLs get
 * normal search params.
 */
export function applyRedirectQueryParams(
  baseUrl: string,
  pairs: ReadonlyArray<{ key: string; value: string }>,
): { ok: true; value: string } | { ok: false; error: string } {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return { ok: false, error: 'destination base URL is invalid.' };
  }
  if (url.protocol !== 'https:') {
    return { ok: false, error: 'destination base URL must use https.' };
  }
  if (!pairs.length) return { ok: true, value: url.toString() };

  if (url.hash) {
    const raw = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
    const splitAt = raw.indexOf('?');
    const path = splitAt === -1 ? raw : raw.slice(0, splitAt);
    const query = new URLSearchParams(splitAt === -1 ? '' : raw.slice(splitAt + 1));
    for (const pair of pairs) query.set(pair.key, pair.value);
    const next = query.toString();
    url.hash = next ? `#${path}?${next}` : `#${path}`;
    return { ok: true, value: url.toString() };
  }

  for (const pair of pairs) url.searchParams.set(pair.key, pair.value);
  return { ok: true, value: url.toString() };
}

/**
 * Destination URL for one rotator click: rotator destination mappings, then the
 * campaign parameter profile. Profile rows win when both set the same key.
 */
export function buildRotatorRedirectUrl(
  baseUrl: string,
  destinationMappings: readonly DestinationParamMapping[],
  campaignMappings: readonly CampaignRedirectMapping[],
  context: RotatorMacroContext,
  landingPageUrl?: string | null,
): { ok: true; value: string } | { ok: false; error: string } {
  const values = trackingValuesForRedirect(context);
  const chosen = fillDestinationMacros(chooseRedirectBaseUrl(baseUrl, landingPageUrl), values);
  const renderedDest: Array<{ key: string; value: string }> = [];
  for (const mapping of destinationMappings) {
    const rendered = renderRotatorMacros(mapping.macro_template, context);
    if (!rendered.ok) return rendered;
    let decoded: string;
    try {
      decoded = decodeURIComponent(rendered.value);
    } catch {
      return { ok: false, error: `macro template for ${mapping.param_key} produced an invalid percent-encoding.` };
    }
    if (!decoded) continue;
    renderedDest.push({ key: mapping.param_key, value: decoded });
  }
  const profile = campaignRedirectParams(campaignMappings, context.landing_page_id, values);
  return applyRedirectQueryParams(chosen, [...renderedDest, ...profile]);
}
