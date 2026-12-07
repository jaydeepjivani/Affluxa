import {
  POSTBACK_MACROS,
  renderPostbackUrl,
  validatePostbackUrlTemplate,
  type PostbackConfig,
  type PostbackEvent,
  type PostbackLog,
  type PostbackMacroContext,
} from '@affluxa/shared';

/** Pure helpers for the /postbacks screens. */

export const OUTCOME_TONE: Record<string, string> = {
  success: 'tone-active',
  failed: 'tone-bad',
  skipped: 'tone-paused',
  duplicate: 'tone-archived',
};

export const POSTBACK_STATUS_TONE: Record<string, string> = {
  active: 'tone-active',
  disabled: 'tone-archived',
};

/** Sample values used for previews (illustrative, never sent anywhere). */
export const SAMPLE_CONTEXT: PostbackMacroContext = {
  click_id: 'c_8f2a91',
  affiliate_id: 'aff_1042',
  campaign_id: 'cmp_77',
  external_lead_id: 'CI4-L-884213',
  status: 'sold',
  payout: 35,
  currency: 'EUR',
  sub1: 'fb',
  sub2: 'spring',
  sub3: '',
  sub4: '',
  sub5: '',
  event_id: 'evt_5d2c',
  timestamp: '1763640000',
};

export function hostOf(template: string): string {
  const match = template.match(/^https?:\/\/([^/?#]+)/i);
  return match ? match[1] : template;
}

/** Split a template into text and macro tokens for highlighting. */
export function templateParts(template: string): Array<{ text: string; macro: boolean; known: boolean }> {
  const known = POSTBACK_MACROS as readonly string[];
  return template
    .split(/(\{[a-z0-9_]+\})/gi)
    .filter(Boolean)
    .map((text) => {
      const macro = /^\{[a-z0-9_]+\}$/i.test(text);
      return { text, macro, known: !macro || known.includes(text) };
    });
}

export type UrlCheck = { ok: boolean; text: string };

/**
 * Safety checks for a template, using the server's validatePostbackUrlTemplate for
 * the verdict and adding a warning for macros that won't be substituted.
 */
export function urlChecks(template: string): { valid: boolean; error: string | null; checks: UrlCheck[]; unknownMacros: string[] } {
  const raw = template.trim();
  const result = validatePostbackUrlTemplate(raw);
  const known = POSTBACK_MACROS as readonly string[];
  const macros = raw.match(/\{[a-z0-9_]+\}/gi) ?? [];
  const unknownMacros = [...new Set(macros.filter((macro) => !known.includes(macro)))];
  const hostHasMacro = /^https:\/\/[^/?#]*\{[a-z0-9_]+\}/i.test(raw);
  const checks: UrlCheck[] = [
    { ok: /^https:\/\//i.test(raw), text: 'Uses https' },
    { ok: Boolean(raw) && !hostHasMacro, text: 'Hostname is fixed (no macros in host)' },
    {
      ok: result.ok || !/private|local/.test(result.error),
      text: 'Public host (no private or local addresses)',
    },
    {
      ok: result.ok || !/secret-like/.test(result.error),
      text: 'No secret-like query parameter names',
    },
    { ok: unknownMacros.length === 0, text: unknownMacros.length ? `Unknown macros: ${unknownMacros.join(', ')}` : 'Only allowed macros' },
  ];
  return { valid: result.ok, error: result.ok ? null : result.error, checks, unknownMacros };
}

export function previewUrl(template: string, context: PostbackMacroContext = SAMPLE_CONTEXT): string | null {
  return validatePostbackUrlTemplate(template.trim()).ok ? renderPostbackUrl(template.trim(), context) : null;
}

/** What the dispatcher would do before any network I/O (mirrors planPostbackDispatch's gates). */
export function dispatchPreview(
  config: (Pick<PostbackConfig, 'status' | 'fire_on'> & { fire_on_status?: readonly string[] | null }) | null,
  eventType: string,
  leadStatus?: string | null,
): { fires: boolean; title: string; detail: string } {
  if (!config) return { fires: false, title: 'Select a postback', detail: 'Pick the configuration to test.' };
  if (config.status !== 'active') {
    return { fires: false, title: 'Will be logged as skipped', detail: 'This postback is disabled, so no request is sent.' };
  }
  if (!config.fire_on.includes(eventType as PostbackEvent)) {
    return { fires: false, title: 'Will be logged as skipped', detail: `This postback doesn’t fire on ${eventType}.` };
  }
  const allowed = config.fire_on_status ?? [];
  const status = leadStatus?.trim() ?? '';
  if (allowed.length > 0 && !allowed.includes(status)) {
    return {
      fires: false,
      title: 'Will be logged as skipped',
      detail: status
        ? `This postback doesn’t fire when the lead status is ${status}.`
        : `This postback only fires for ${allowed.join(', ')}.`,
    };
  }
  return {
    fires: true,
    title: 'Will send a real request',
    detail: 'Unless this event ID already succeeded (then it’s logged as a duplicate).',
  };
}

export function latencyLabel(ms: number | null): string {
  return ms == null ? '—' : `${ms} ms`;
}

export function successRate(logs: Pick<PostbackLog, 'outcome'>[]): string {
  const attempted = logs.filter((log) => log.outcome === 'success' || log.outcome === 'failed');
  if (!attempted.length) return '—';
  return `${Math.round((attempted.filter((log) => log.outcome === 'success').length / attempted.length) * 100)}%`;
}

/** One-line description of a dispatch attempt: response status, latency or error. */
export function logSummary(log: Pick<PostbackLog, 'event_type' | 'response_status' | 'latency_ms' | 'error_message'>): string {
  const parts: string[] = [log.event_type];
  if (log.response_status != null) parts.push(`HTTP ${log.response_status}`);
  if (log.latency_ms != null) parts.push(latencyLabel(log.latency_ms));
  if (log.error_message) parts.push(log.error_message);
  return parts.join(' · ');
}
