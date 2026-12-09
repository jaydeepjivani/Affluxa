import {
  LEAD_STATUSES,
  POSTBACK_EVENTS,
  POSTBACK_MACROS,
  type LeadStatus,
  type PostbackConfig,
  type PostbackEvent,
  type PostbackLog,
  type PostbackMacroContext,
} from '@affluxa/shared';
import { SAMPLE_CONTEXT, successRate } from '@/lib/postbacks/postback-view';

/** Pure helpers for /portal/postbacks, /new, /[id] and /logs (safe for client components). */

export const POSTBACKS_PATH = '/portal/postbacks';
export const POSTBACKS_NEW_PATH = `${POSTBACKS_PATH}/new`;
export const POSTBACKS_LOGS_PATH = `${POSTBACKS_PATH}/logs`;

/** Configure screen for one of the affiliate's own endpoints. */
export function postbackEditPath(id: string): string {
  return `${POSTBACKS_PATH}/${encodeURIComponent(id)}`;
}

/** Delivery logs, optionally pre-filtered to one endpoint. */
export function postbackLogsPath(configId?: string | null): string {
  return configId ? `${POSTBACKS_LOGS_PATH}?config=${encodeURIComponent(configId)}` : POSTBACKS_LOGS_PATH;
}

/**
 * Old single-page URLs → the split screens: ?new=1 → /new, ?edit=<id> → /<id> (errors carried
 * over), ?outcome= / ?page= (the old history card) → /logs. Null when the URL is already current.
 */
export function legacyPostbacksRedirect(params: {
  new?: string;
  edit?: string;
  error?: string;
  outcome?: string;
  page?: string;
}): string | null {
  const withError = (path: string) => (params.error ? `${path}?${new URLSearchParams({ error: params.error })}` : path);
  if (params.edit) return withError(postbackEditPath(params.edit));
  if (params.new) return withError(POSTBACKS_NEW_PATH);
  if (params.outcome || params.page) {
    const query = new URLSearchParams();
    if (params.outcome) query.set('outcome', params.outcome);
    if (params.page) query.set('page', params.page);
    return `${POSTBACKS_LOGS_PATH}?${query}`;
  }
  return null;
}

/** Same copy as the Expo app (apps/affiliate/src/screens/PostbacksScreen.ts). */
export const POSTBACKS_COPY = {
  title: 'Postbacks',
  description: 'Manage your own postback endpoints and review redacted delivery history.',
} as const;

/** Partner postbacks always fire on an accepted lead whose status is sold. */
export const PORTAL_POSTBACK_EVENT = 'lead.accepted' as const satisfies PostbackEvent;
export const PORTAL_POSTBACK_LEAD_STATUS = 'sold' as const satisfies LeadStatus;

export const PORTAL_EVENTS: Array<{ event: PostbackEvent; label: string; detail: string }> = [
  { event: 'lead.accepted', label: 'Accepted', detail: 'Buyer accepted the lead' },
  { event: 'lead.sold', label: 'Sold', detail: 'Lead was sold — you earn' },
  { event: 'lead.payout_updated', label: 'Payout changed', detail: 'Your payout for a lead was corrected' },
  { event: 'lead.rejected', label: 'Rejected', detail: 'Buyer rejected after review' },
  { event: 'lead.filtered', label: 'Filtered', detail: 'Stopped by a quality filter' },
  { event: 'lead.status_changed', label: 'Status changed', detail: 'Lead moved to a new status' },
];

export const PORTAL_STATUSES: Array<{ status: LeadStatus; label: string }> = [
  { status: 'created', label: 'Created' },
  { status: 'accepted', label: 'Accepted' },
  { status: 'filtered', label: 'Filtered' },
  { status: 'sold', label: 'Sold' },
  { status: 'rejected', label: 'Rejected' },
  { status: 'corrected', label: 'Corrected' },
];

export const MACRO_HELP: Record<(typeof POSTBACK_MACROS)[number], string> = {
  '{click_id}': 'Your click ID',
  '{affiliate_id}': 'Your affiliate ID',
  '{campaign_id}': 'Campaign ID',
  '{external_lead_id}': 'Lead reference',
  '{status}': 'accepted, sold, …',
  '{payout}': 'Your payout amount',
  '{currency}': 'EUR, GBP, …',
  '{sub1}': 'Sub ID 1',
  '{sub2}': 'Sub ID 2',
  '{sub3}': 'Sub ID 3',
  '{sub4}': 'Sub ID 4',
  '{sub5}': 'Sub ID 5',
  '{event_id}': 'Unique event ID (dedupe on this)',
  '{timestamp}': 'Unix time of the event',
};

export const OUTCOME_LABEL: Record<string, string> = {
  success: 'Delivered',
  failed: 'Failed',
  skipped: 'Not sent',
  duplicate: 'Duplicate',
};

/** Outcome tabs. "Not sent" covers skipped and duplicate attempts. */
export const PORTAL_OUTCOME_TABS = [
  { value: '', label: 'All' },
  { value: 'success', label: 'Delivered' },
  { value: 'failed', label: 'Failed' },
  { value: 'skipped', label: 'Not sent' },
] as const;

export const PORTAL_LOG_PAGE_SIZES = [10, 25, 50, 100] as const;
export const PORTAL_LOG_PAGE_SIZE = 25;

export type PortalLogFilters = {
  /** postback_config_id */
  config?: string;
  /** event_type */
  event?: string;
  q?: string;
};

/**
 * Endpoint / event / search filters for the delivery logs (outcome is a separate tab).
 * Search covers what the affiliate sees: event ID, event type, redacted URL and HTTP code —
 * never the lead reference.
 */
export function filterPortalLogs<T extends Pick<PostbackLog, 'postback_config_id' | 'event_type' | 'event_id' | 'request_url_redacted' | 'response_status'>>(
  logs: readonly T[],
  filters: PortalLogFilters,
): T[] {
  const needle = (filters.q ?? '').trim().toLowerCase();
  return logs.filter(
    (log) =>
      (!filters.config || log.postback_config_id === filters.config) &&
      (!filters.event || log.event_type === filters.event) &&
      (!needle ||
        [log.event_id, log.event_type, log.request_url_redacted, log.response_status == null ? '' : String(log.response_status)].some((value) =>
          value.toLowerCase().includes(needle),
        )),
  );
}

/** Summary row above the logs table, for the current endpoint / event / search scope. */
export function portalLogKpis(logs: Pick<PostbackLog, 'outcome'>[]) {
  return {
    attempts: logs.length,
    delivered: logs.filter((log) => log.outcome === 'success').length,
    failed: logs.filter((log) => log.outcome === 'failed').length,
    notSent: logs.filter((log) => matchesOutcome(log, 'skipped')).length,
  };
}

/** "86% delivered" for an endpoint card (sent requests only), or null with nothing sent. */
export function endpointDeliveryRate(logs: Pick<PostbackLog, 'outcome'>[]): string | null {
  const rate = successRate(logs);
  return rate === '—' ? null : `${rate} delivered`;
}

/** Colour key for an HTTP status: 2xx ok, any other code bad, no response muted. */
export function httpTone(status: number | null): 'ok' | 'bad' | 'mutedText' {
  if (status == null) return 'mutedText';
  return status >= 200 && status < 300 ? 'ok' : 'bad';
}

export function eventLabel(event: string): string {
  return PORTAL_EVENTS.find((row) => row.event === event)?.label ?? event;
}

/** Events in the canonical order (POSTBACK_EVENTS), keeping only known ones. */
export function orderedEvents(events: readonly string[]): PostbackEvent[] {
  return POSTBACK_EVENTS.filter((event) => events.includes(event));
}

/** Statuses in the canonical order, keeping only known ones. */
export function orderedStatuses(statuses: readonly string[]): LeadStatus[] {
  return LEAD_STATUSES.filter((status) => statuses.includes(status));
}

export function matchesOutcome(log: Pick<PostbackLog, 'outcome'>, outcome: string | undefined): boolean {
  if (!outcome) return true;
  if (outcome === 'skipped') return log.outcome === 'skipped' || log.outcome === 'duplicate';
  return log.outcome === outcome;
}

/** Plain-language account of one delivery attempt. */
export function explainAttempt(
  log: Pick<PostbackLog, 'outcome' | 'attempt' | 'response_status' | 'error_message'>,
): string {
  if (log.outcome === 'success') return `Delivered on attempt ${log.attempt}.`;
  if (log.outcome === 'duplicate') return 'This event was already delivered successfully — not sent again.';
  if (log.outcome === 'skipped') {
    const reason = log.error_message ?? '';
    if (reason === 'disabled') return 'Endpoint was disabled, so nothing was sent.';
    if (reason === 'event_not_configured') return 'This endpoint isn’t subscribed to that event.';
    if (reason === 'status_not_configured') return 'This endpoint isn’t subscribed to that lead status.';
    if (reason.startsWith('unsafe_url')) return 'The URL failed the safety checks, so nothing was sent.';
    return 'Nothing was sent for this event.';
  }
  if (log.response_status != null) return `Your server answered HTTP ${log.response_status}.`;
  return log.error_message ? `No answer from your server (${log.error_message}).` : 'No answer from your server.';
}

export function latencyText(ms: number | null): string {
  if (ms == null) return '—';
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`;
}

/**
 * FormData → the JSON body POST /api/affiliate/postbacks and PATCH /[id] accept. There is
 * deliberately no affiliate_id: the service always uses the signed-in affiliate.
 */
export function portalPostbackPayload(formData: FormData) {
  return {
    campaign_id: String(formData.get('campaign_id') ?? '') || null,
    name: String(formData.get('name') ?? ''),
    status: String(formData.get('status') ?? 'active'),
    url_template: String(formData.get('url_template') ?? ''),
    fire_on: String(formData.get('fire_on') ?? ''),
    fire_on_status: String(formData.get('fire_on_status') ?? ''),
    http_method: String(formData.get('http_method') ?? 'GET'),
    secret_header_name: String(formData.get('secret_header_name') ?? '') || null,
    secret_value: String(formData.get('secret_value') ?? '') || null,
  };
}

/** Session / service error codes → text for the error banner. Other messages pass through. */
export function portalErrorText(message: string): string {
  switch (message) {
    case 'FORBIDDEN':
      return 'You don’t have permission to do that.';
    case 'INACTIVE':
      return 'Your account is inactive. Contact your account manager.';
    case 'PROFILE_REQUIRED':
      return 'Your account isn’t linked to a partner company yet.';
    case 'UNAUTHENTICATED':
      return 'Your session has ended. Sign in again.';
    default:
      return message;
  }
}

export function postbackSavedMessage(saved: string | undefined): { title: string; detail: string } | null {
  switch (saved) {
    case 'created':
      return { title: 'Endpoint added.', detail: 'It fires on the next matching event.' };
    case 'updated':
      return { title: 'Changes saved.', detail: 'They apply to the next event.' };
    case 'enabled':
      return { title: 'Endpoint resumed.', detail: 'It is active again.' };
    case 'disabled':
      return { title: 'Endpoint paused.', detail: 'Events are logged as not sent until you resume it.' };
    default:
      return saved ? { title: 'Changes saved.', detail: 'They apply to the next event.' } : null;
  }
}

export function scopeLabel(campaignId: string | null, campaignNames: ReadonlyMap<string, string>): string {
  if (!campaignId) return 'All my campaigns';
  return campaignNames.get(campaignId) ?? `Campaign ${campaignId.slice(0, 8)}…`;
}

export function postbackKpis(configs: Pick<PostbackConfig, 'status'>[], logs: Pick<PostbackLog, 'outcome'>[]) {
  const delivered = logs.filter((log) => log.outcome === 'success').length;
  const failed = logs.filter((log) => log.outcome === 'failed').length;
  return {
    active: configs.filter((config) => config.status === 'active').length,
    total: configs.length,
    delivered,
    failed,
    rate: successRate(logs),
  };
}

/** Latest attempt that actually sent a request (success / failed), for the endpoint card. */
export function lastSent<T extends Pick<PostbackLog, 'outcome'>>(logs: T[]): T | null {
  return logs.find((log) => log.outcome === 'success' || log.outcome === 'failed') ?? null;
}

/** Preview values: the affiliate's own ID and chosen campaign, sample values for the rest. */
export function portalSampleContext(affiliateId: string, campaignId: string | null): PostbackMacroContext {
  return {
    ...SAMPLE_CONTEXT,
    affiliate_id: affiliateId,
    campaign_id: campaignId || SAMPLE_CONTEXT.campaign_id,
  };
}

/** A delivery attempt as the portal shows it: no lead reference, no idempotency internals. */
export type PortalPostbackLogRow = {
  id: string;
  configName: string;
  event_id: string;
  event_type: string;
  eventLabel: string;
  attempt: number;
  request_method: string;
  request_url_redacted: string;
  response_status: number | null;
  response_body_redacted: string | null;
  latency: string;
  outcome: string;
  outcomeLabel: string;
  explain: string;
  when: string;
};

export function toPortalLogRow(log: PostbackLog, configName: string, when: string): PortalPostbackLogRow {
  return {
    id: log.id,
    configName,
    event_id: log.event_id,
    event_type: log.event_type,
    eventLabel: eventLabel(log.event_type),
    attempt: log.attempt,
    request_method: log.request_method,
    request_url_redacted: log.request_url_redacted,
    response_status: log.response_status,
    response_body_redacted: log.response_body_redacted,
    latency: latencyText(log.latency_ms),
    outcome: log.outcome,
    outcomeLabel: OUTCOME_LABEL[log.outcome] ?? log.outcome,
    explain: explainAttempt(log),
    when,
  };
}
