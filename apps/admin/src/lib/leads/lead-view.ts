import type { LeadDetail, LeadProjection, LeadTracking, PostbackLog } from '@affluxa/shared';

/** Pure helpers for the lead screens (admin only). */

export const LEAD_STATUS_TONE: Record<string, string> = {
  sold: 'tone-active',
  accepted: 'tone-draft',
  corrected: 'tone-draft',
  created: 'tone-archived',
  filtered: 'tone-paused',
  rejected: 'tone-bad',
};

export function leadPayoutLabel(lead: Pick<LeadProjection, 'payout' | 'currency'>): string {
  return lead.payout == null ? '—' : `${lead.payout} ${lead.currency ?? ''}`.trim();
}

export function regionLabel(lead: Pick<LeadProjection, 'region' | 'country'>, separator = ', '): string {
  return [lead.region, lead.country].filter(Boolean).join(separator) || '—';
}

export type LeadPrimeRequirement = {
  label: string;
  detail: string;
};

/** Identity shown when a lead cannot be opened because attribution is incomplete. */
export type LeadPrimeGap = {
  id: string;
  external_lead_id: string;
  status: string;
  missing: LeadPrimeRequirement[];
};

/**
 * Partner, campaign, and a click that matches an Affluxa rotator click.
 * A lead with none of these stays closed for an employee.
 */
export function missingPrimeRequirements(
  lead: Pick<LeadProjection, 'affiliate_id' | 'campaign_id' | 'tracking'>,
): LeadPrimeRequirement[] {
  const missing: LeadPrimeRequirement[] = [];
  if (!lead.affiliate_id) {
    missing.push({
      label: 'Partner',
      detail: 'An Affluxa partner has to be stored on this lead.',
    });
  }
  if (!lead.campaign_id) {
    missing.push({
      label: 'Campaign',
      detail: 'An Affluxa campaign has to be stored on this lead.',
    });
  }
  const clickId = String(lead.tracking?.click_id ?? '').trim();
  if (!clickId) {
    missing.push({
      label: 'Click',
      detail: 'A click id has to be stored on this lead.',
    });
  } else if (!lead.affiliate_id) {
    missing.push({
      label: 'Matching click',
      detail: 'The click id has to match an Affluxa rotator click so the partner and campaign can be copied.',
    });
  }
  return missing;
}

export function leadPrimeGap(
  lead: Pick<LeadProjection, 'id' | 'external_lead_id' | 'status' | 'affiliate_id' | 'campaign_id' | 'tracking'>,
): LeadPrimeGap {
  return {
    id: lead.id,
    external_lead_id: lead.external_lead_id,
    status: lead.status,
    missing: missingPrimeRequirements(lead),
  };
}

const TRACKING_KEYS: Array<[keyof LeadTracking, string]> = [
  ['click_id', 'click'],
  ['rotator_id', 'rotator'],
  ['destination_id', 'dest'],
  ['landing_page_id', 'lp'],
  ['subid', 'subid'],
  ['subid1', 'subid1'],
  ['subid2', 'subid2'],
  ['subid3', 'subid3'],
];

/** Tracking values present on the lead, as short key/value pairs. */
export function trackingEntries(tracking: LeadTracking): Array<{ key: string; label: string; value: string }> {
  return TRACKING_KEYS.filter(([key]) => tracking[key]).map(([key, label]) => ({ key, label, value: String(tracking[key]) }));
}

export type TimelineEntry = { id: string; kind: 'status' | 'payout' | 'filter'; title: string; detail: string; eventId: string; occurredAt: string };

/** Status, payout and filter history merged newest first. */
export function leadTimeline(lead: Pick<LeadDetail, 'status_history' | 'payout_history' | 'filter_logs'>): TimelineEntry[] {
  return [
    ...lead.status_history.map((row) => ({
      id: `s-${row.id}`,
      kind: 'status' as const,
      title: `Status → ${row.to_status}`,
      detail: row.from_status ? `from ${row.from_status}` : 'initial status',
      eventId: row.event_id,
      occurredAt: row.occurred_at,
    })),
    ...lead.payout_history.map((row) => ({
      id: `p-${row.id}`,
      kind: 'payout' as const,
      title: `Payout ${row.payout}${row.currency ? ` ${row.currency}` : ''}`,
      detail: row.event_id.startsWith('admin-payout-') ? 'set by an admin' : 'payout updated',
      eventId: row.event_id,
      occurredAt: row.occurred_at,
    })),
    ...lead.filter_logs.map((row) => ({
      id: `f-${row.id}`,
      kind: 'filter' as const,
      title: 'Filtered',
      detail: row.filter_reason,
      eventId: row.event_id,
      occurredAt: row.occurred_at,
    })),
  ].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
}

export type LeadPostbackAttempt = {
  id: string;
  configId: string;
  name: string;
  eventType: string;
  leadStatus: string | null;
  outcome: string;
  attempt: number;
  method: string;
  httpStatus: number | null;
  latencyMs: number | null;
  error: string | null;
  url: string;
  responseBody: string | null;
  occurredAt: string;
};

/** Dispatch attempts for one lead, newest first, with the config name and the URL that was sent. */
export function leadPostbackAttempts(
  logs: readonly PostbackLog[],
  names: ReadonlyMap<string, string>,
): LeadPostbackAttempt[] {
  return [...logs]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((log) => ({
      id: log.id,
      configId: log.postback_config_id,
      name: names.get(log.postback_config_id) ?? 'Postback',
      eventType: log.event_type,
      leadStatus: log.lead_status ?? null,
      outcome: log.outcome,
      attempt: log.attempt,
      method: log.request_method,
      httpStatus: log.response_status,
      latencyMs: log.latency_ms,
      error: log.error_message,
      url: log.request_url_redacted,
      responseBody: log.response_body_redacted,
      occurredAt: log.created_at,
    }));
}
