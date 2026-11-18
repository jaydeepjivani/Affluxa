/** Canonical lead status vocabulary (M09 ↔ M03 coordination). */
export const LEAD_STATUSES = [
  'created',
  'accepted',
  'filtered',
  'sold',
  'rejected',
  'corrected',
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_EVENT_TYPES = [
  'lead.created',
  'lead.status_changed',
  'lead.accepted',
  'lead.sold',
  'lead.filtered',
  'lead.payout_updated',
  'lead.corrected',
] as const;
export type LeadEventType = (typeof LEAD_EVENT_TYPES)[number];

/** Higher rank wins when comparing event order for the same lead. */
const STATUS_RANK: Record<LeadStatus, number> = {
  created: 10,
  filtered: 20,
  rejected: 20,
  accepted: 30,
  sold: 40,
  corrected: 50,
};

export type LeadTracking = {
  click_id?: string | null;
  rotator_id?: string | null;
  destination_id?: string | null;
  landing_page_id?: string | null;
  subid?: string | null;
  subid1?: string | null;
  subid2?: string | null;
  subid3?: string | null;
};

export type LeadProjection = {
  id: string;
  integration_id: string;
  external_lead_id: string;
  campaign_external_id: string | null;
  affiliate_external_id: string | null;
  campaign_id: string | null;
  affiliate_id: string | null;
  status: LeadStatus;
  region: string | null;
  country: string | null;
  payout: number | null;
  currency: string | null;
  filter_reason: string | null;
  tracking: LeadTracking;
  fields: Record<string, unknown>;
  metadata: Record<string, unknown>;
  source_occurred_at: string | null;
  accepted_at: string | null;
  sold_at: string | null;
  last_event_id: string | null;
  last_event_occurred_at: string | null;
  created_at: string;
  updated_at: string;
};

export function isLeadStatus(value: unknown): value is LeadStatus {
  return typeof value === 'string' && (LEAD_STATUSES as readonly string[]).includes(value);
}

export function isLeadEventType(value: unknown): value is LeadEventType {
  return typeof value === 'string' && (LEAD_EVENT_TYPES as readonly string[]).includes(value);
}

export function statusRank(status: LeadStatus): number {
  return STATUS_RANK[status];
}

/**
 * Decide whether an incoming event should update the current projection.
 * Later occurred_at wins; equal timestamps use status rank then event_id lexicographic tie-break.
 */
export function shouldApplyEvent(input: {
  currentOccurredAt: string | null;
  currentEventId: string | null;
  currentStatus: LeadStatus;
  incomingOccurredAt: string;
  incomingEventId: string;
  incomingStatus: LeadStatus;
  forceCorrection?: boolean;
}): 'apply' | 'stale' | 'duplicate_event' {
  if (
    input.currentEventId &&
    input.currentEventId === input.incomingEventId
  ) {
    return 'duplicate_event';
  }

  if (input.forceCorrection) {
    return 'apply';
  }

  if (!input.currentOccurredAt) {
    return 'apply';
  }

  const currentMs = Date.parse(input.currentOccurredAt);
  const incomingMs = Date.parse(input.incomingOccurredAt);
  if (!Number.isFinite(incomingMs)) {
    return 'stale';
  }
  if (!Number.isFinite(currentMs) || incomingMs > currentMs) {
    return 'apply';
  }
  if (incomingMs < currentMs) {
    return 'stale';
  }

  // Same timestamp: prefer higher status rank, then newer event_id.
  const rankDiff = statusRank(input.incomingStatus) - statusRank(input.currentStatus);
  if (rankDiff > 0) return 'apply';
  if (rankDiff < 0) return 'stale';
  if (input.incomingEventId > (input.currentEventId ?? '')) return 'apply';
  return 'stale';
}

export function statusFromEventType(
  eventType: LeadEventType,
  explicitStatus?: string | null,
): LeadStatus | null {
  if (explicitStatus && isLeadStatus(explicitStatus)) {
    return explicitStatus;
  }
  switch (eventType) {
    case 'lead.created':
      return 'created';
    case 'lead.accepted':
      return 'accepted';
    case 'lead.sold':
      return 'sold';
    case 'lead.filtered':
      return 'filtered';
    case 'lead.corrected':
      return 'corrected';
    case 'lead.status_changed':
      return explicitStatus && isLeadStatus(explicitStatus) ? explicitStatus : null;
    case 'lead.payout_updated':
      return null;
    default:
      return null;
  }
}

export function eventIncrementsAcceptedCap(eventType: LeadEventType): boolean {
  return eventType === 'lead.accepted';
}

export function eventEnqueuesWhatsApp(eventType: LeadEventType): boolean {
  return eventType === 'lead.sold';
}

export function eventUpdatesPayout(eventType: LeadEventType): boolean {
  return eventType === 'lead.payout_updated' || eventType === 'lead.sold';
}
