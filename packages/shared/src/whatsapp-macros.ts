/** M06.3 — Approved WhatsApp template macros (fail-closed; no customer PII by default). */

export const APPROVED_WHATSAPP_MACROS = [
  'affiliate_id',
  'affiliate_name',
  'campaign_id',
  'external_lead_id',
  'event_id',
  'payout',
  'currency',
  'timestamp',
] as const;

export type ApprovedWhatsAppMacro = (typeof APPROVED_WHATSAPP_MACROS)[number];

export type WhatsAppMacroContext = {
  affiliate_id?: string | null;
  affiliate_name?: string | null;
  campaign_id?: string | null;
  external_lead_id?: string | null;
  event_id?: string | null;
  payout?: string | number | null;
  currency?: string | null;
  timestamp?: string | null;
};

const MACRO_TOKEN_RE = /\{([a-z0-9_]+)\}/gi;

export function listWhatsAppMacrosInTemplate(template: string): string[] {
  const found = new Set<string>();
  for (const match of template.matchAll(MACRO_TOKEN_RE)) {
    found.add(match[1].toLowerCase());
  }
  return [...found];
}

export function findUnknownWhatsAppMacros(template: string): string[] {
  const approved = new Set<string>(APPROVED_WHATSAPP_MACROS);
  return listWhatsAppMacrosInTemplate(template).filter((name) => !approved.has(name));
}

export function validateWhatsAppMacroTemplate(
  template: string,
): { ok: true } | { ok: false; error: string } {
  const raw = String(template ?? '');
  if (!raw.trim()) {
    return { ok: false, error: 'template body is required.' };
  }
  if (raw.length > 4096) {
    return { ok: false, error: 'template body must be at most 4096 characters.' };
  }
  const unknown = findUnknownWhatsAppMacros(raw);
  if (unknown.length > 0) {
    return {
      ok: false,
      error: `unknown macros rejected: ${unknown.join(', ')}`,
    };
  }
  return { ok: true };
}

function stringifyMacroValue(value: string | number | null | undefined): string {
  if (value == null) return '';
  return String(value);
}

/**
 * Render WhatsApp template macros. Values are escaped for control characters
 * but not URL-encoded (message body, not URL).
 */
export function renderWhatsAppMacros(
  template: string,
  context: WhatsAppMacroContext,
): { ok: true; value: string } | { ok: false; error: string } {
  const validated = validateWhatsAppMacroTemplate(template);
  if (!validated.ok) return validated;

  const map: Record<ApprovedWhatsAppMacro, string> = {
    affiliate_id: stringifyMacroValue(context.affiliate_id),
    affiliate_name: stringifyMacroValue(context.affiliate_name),
    campaign_id: stringifyMacroValue(context.campaign_id),
    external_lead_id: stringifyMacroValue(context.external_lead_id),
    event_id: stringifyMacroValue(context.event_id),
    payout: stringifyMacroValue(context.payout),
    currency: stringifyMacroValue(context.currency),
    timestamp: stringifyMacroValue(context.timestamp),
  };

  let out = template;
  for (const [macro, value] of Object.entries(map)) {
    // Strip control characters from interpolated values.
    const safe = value.replace(/[\u0000-\u001f\u007f]/g, '');
    out = out.split(`{${macro}}`).join(safe);
  }
  return { ok: true, value: out };
}
