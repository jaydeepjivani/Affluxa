/** Pure helpers for /notification-logs and /whatsapp (safe for client components). */

export const LOG_OUTCOMES = ['accepted', 'sent', 'delivered', 'read', 'failed', 'skipped', 'dead_letter'] as const;

export const OUTCOME_TONE: Record<string, string> = {
  queued: 'tone-draft',
  accepted: 'tone-draft',
  sent: 'tone-draft',
  delivered: 'tone-active',
  read: 'tone-active',
  skipped: 'tone-paused',
  failed: 'tone-bad',
  dead_letter: 'tone-bad',
  duplicate: 'tone-archived',
  pending: 'tone-draft',
  processing: 'tone-draft',
};

export function outcomeLabel(outcome: string): string {
  const text = outcome.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Why the worker skipped a message, in the order it checks (evaluateNotificationEligibility). */
export const SKIP_REASONS: Array<{ code: string; title: string; detail: string }> = [
  { code: 'provider_disabled', title: 'Outbound sends are enabled', detail: 'Provider connection has “Enable outbound sends” on.' },
  { code: 'missing_affiliate', title: 'The sold lead has an affiliate', detail: 'Leads without an affiliate are never messaged.' },
  { code: 'missing_preferences', title: 'The affiliate has WhatsApp preferences', detail: 'The affiliate has set up WhatsApp in their portal.' },
  { code: 'admin_suspended', title: 'The affiliate isn’t suspended', detail: 'An admin suspension always wins over the affiliate’s own settings.' },
  { code: 'event_preference_disabled', title: 'The affiliate wants this event', detail: 'Per-event opt-out in the affiliate portal.' },
  { code: 'no_enabled_rule', title: 'An enabled rule exists for the event', detail: 'At least one enabled rule for lead.sold.' },
  {
    code: 'no_matching_rule',
    title: 'A rule matches campaign, opt-in and verification',
    detail: 'The rule’s campaigns include the lead’s campaign (none = all), and opt-in / verified requirements are met.',
  },
];

/** Plain-language explanation for a skip reason or provider error, if we know it. */
export function explainReason(reason: string | null | undefined): string | null {
  if (!reason) return null;
  const known = SKIP_REASONS.find((r) => reason.includes(r.code));
  if (known) return `Skipped: ${known.code.replace(/_/g, ' ')} — ${known.detail}`;
  return null;
}

/** "YYYY-MM-DDTHH:mm" (UTC) for an ISO time — the same shape the from/to inputs post. */
export function toLocalInput(iso: string): string {
  return iso.slice(0, 16);
}

/** Quick date ranges ending now, as `from` values. */
export function quickRanges(nowIso: string): Array<{ label: string; from: string }> {
  const now = Date.parse(nowIso);
  const hours = (h: number) => toLocalInput(new Date(now - h * 3600_000).toISOString());
  return [
    { label: '24h', from: hours(24) },
    { label: '7 days', from: hours(24 * 7) },
    { label: '30 days', from: hours(24 * 30) },
  ];
}

export function prettyJson(value: unknown): string {
  if (value == null) return '—';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

/**
 * Share of send attempts the provider accepted. Logs are written per worker attempt
 * (accepted / failed / dead_letter / skipped); later delivery callbacks update the queue,
 * not the logs, so this is an acceptance rate, not a delivery rate.
 */
export function acceptedRate(outcomes: string[]): number | null {
  const sent = outcomes.filter((o) => ['accepted', 'sent', 'delivered', 'read', 'failed', 'dead_letter'].includes(o));
  if (!sent.length) return null;
  return sent.filter((o) => o !== 'failed' && o !== 'dead_letter').length / sent.length;
}

/** Search keys the page and the CSV export both match `q` against. */
export const LOG_SEARCH_KEYS = ['affiliate_id', 'event_type', 'outcome', 'phone_redacted', 'error_message'];

/**
 * CSV export columns: the identifiers and outcome already shown in the table. Phones and
 * request/response payloads stay out of the file (they're only viewable, redacted, on screen).
 */
export const LOG_EXPORT_COLUMNS = [
  { key: 'created_at', header: 'created_at' },
  { key: 'affiliate_id', header: 'affiliate_id' },
  { key: 'affiliate_name', header: 'affiliate_name' },
  { key: 'event_type', header: 'event_type' },
  { key: 'event_id', header: 'event_id' },
  { key: 'template_id', header: 'template_id' },
  { key: 'queue_id', header: 'queue_id' },
  { key: 'attempt', header: 'attempt' },
  { key: 'outcome', header: 'outcome' },
  { key: 'error_message', header: 'error_message' },
];

export function toLogExportRows(
  logs: Array<{
    created_at: string;
    affiliate_id: string | null;
    event_type: string;
    event_id: string | null;
    template_id: string | null;
    queue_id: string | null;
    attempt: number;
    outcome: string;
    error_message: string | null;
  }>,
  affiliateName: (id: string) => string | undefined,
): Array<Record<string, unknown>> {
  return logs.map((log) => ({
    created_at: log.created_at,
    affiliate_id: log.affiliate_id,
    affiliate_name: log.affiliate_id ? affiliateName(log.affiliate_id) ?? '' : '',
    event_type: log.event_type,
    event_id: log.event_id,
    template_id: log.template_id,
    queue_id: log.queue_id,
    attempt: log.attempt,
    outcome: log.outcome,
    error_message: log.error_message,
  }));
}
