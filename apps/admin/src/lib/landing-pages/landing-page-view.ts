import { APPROVED_ROTATOR_MACROS, validateDestinationUrl } from '@affluxa/shared';

/** Pure helpers for the landing page screens. */

export const HEALTH_TONE: Record<string, string> = {
  healthy: 'tone-active',
  degraded: 'tone-paused',
  down: 'tone-bad',
  unknown: 'tone-archived',
};

export const LANDING_STATUS_TONE: Record<string, string> = {
  approved: 'tone-active',
  draft: 'tone-draft',
  disabled: 'tone-archived',
  unhealthy: 'tone-bad',
};

/** Why a page is (not) assignable to rotators — mirrors isAssignableLandingPage. */
export function assignabilityChecks(page: { status: string; health_status: string }): Array<{ ok: boolean; text: string }> {
  return [
    { ok: page.status === 'approved', text: page.status === 'approved' ? 'Status is approved' : `Status is ${page.status} — must be approved` },
    { ok: page.health_status !== 'down', text: page.health_status === 'down' ? 'Health is down' : `Health is ${page.health_status} (not down)` },
  ];
}

export function assignabilityReason(page: { status: string; health_status: string }): string {
  if (page.status !== 'approved') return `${page.status}`;
  if (page.health_status === 'down') return 'health down';
  return 'in rotation';
}

/** Values a sample click would substitute for each approved macro (illustrative). */
export const SAMPLE_MACROS: Record<string, string> = {
  affiliate_id: 'aff_1042',
  campaign_id: 'cmp_77',
  rotator_id: 'rot_12',
  click_id: 'c_8f2a91',
  subid: 'fb',
  subid1: 'spring',
  subid2: 'feed',
  subid3: 'v2',
  source: 'facebook',
  destination_id: 'dst_3',
  landing_page_id: 'lp_9',
  timestamp: '1763640000',
};

export type UrlBreakdown =
  | { ok: false; error: string }
  | {
      ok: true;
      host: string;
      path: string;
      params: Array<{ key: string; value: string; macro: string | null; known: boolean }>;
      unknownMacros: string[];
      resolved: string;
    };

function macrosIn(text: string): string[] {
  return [...text.matchAll(/\{([^{}]+)\}/g)].map((match) => match[1]);
}

/** Host, path and query params of a destination URL, using the server's URL rules. */
export function breakdownUrl(raw: string): UrlBreakdown {
  const checked = validateDestinationUrl(raw);
  if (!checked.ok) return checked;
  const url = new URL(checked.value);
  const known = APPROVED_ROTATOR_MACROS as readonly string[];
  const params = [...url.searchParams.entries()].map(([key, value]) => {
    const macro = macrosIn(value)[0] ?? null;
    return { key, value, macro, known: macro ? known.includes(macro) : true };
  });
  // Macros may be literal ({x}) or percent-encoded (%7Bx%7D). Never decodeURIComponent the
  // raw value: a stray "%" (e.g. "50%off") is valid for the server but makes it throw.
  const literal = raw.replace(/%7B([^%{}]+)%7D/gi, '{$1}');
  const unknownMacros = [...new Set(macrosIn(literal).filter((name) => !known.includes(name)))];
  const resolved = checked.value.replace(/\{([^{}]+)\}|%7B([^%]+)%7D/gi, (whole, a?: string, b?: string) => {
    const name = a ?? b ?? '';
    return SAMPLE_MACROS[name] ?? whole;
  });
  return { ok: true, host: url.host, path: url.pathname, params, unknownMacros, resolved };
}

/** Same comma split / trim / dedupe as the server's parseLabels. */
export function parseLabelsPreview(raw: string): string[] {
  const labels: string[] = [];
  for (const part of raw.split(/[,]+/).map((item) => item.trim()).filter(Boolean)) {
    if (!labels.includes(part)) labels.push(part);
  }
  return labels;
}

export function hostAndPath(url: string): { host: string; rest: string } {
  try {
    const parsed = new URL(url);
    return { host: parsed.host, rest: `${parsed.pathname}${parsed.search}` };
  } catch {
    return { host: url, rest: '' };
  }
}
