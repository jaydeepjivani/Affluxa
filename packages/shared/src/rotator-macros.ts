/** M04.2 — Approved rotator destination macros and URL rendering. */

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

  const map: Record<ApprovedRotatorMacro, string> = {
    affiliate_id: encodeMacroValue(context.affiliate_id),
    campaign_id: encodeMacroValue(context.campaign_id),
    rotator_id: encodeMacroValue(context.rotator_id),
    click_id: encodeMacroValue(context.click_id),
    subid: encodeMacroValue(context.subid),
    subid1: encodeMacroValue(context.subid1),
    subid2: encodeMacroValue(context.subid2),
    subid3: encodeMacroValue(context.subid3),
    source: encodeMacroValue(context.source),
    destination_id: encodeMacroValue(context.destination_id),
    landing_page_id: encodeMacroValue(context.landing_page_id),
    timestamp: encodeMacroValue(context.timestamp),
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
