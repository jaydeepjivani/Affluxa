import {
  LEAD_STATUSES,
  type LeadProjection,
  type LeadStatus,
  type LeadTracking,
} from './lead-projection';
import { parsePageParams, paginateArray, type PageResult } from './pagination';

export type LeadFilterLog = {
  id: string;
  lead_id: string;
  integration_id: string;
  event_id: string;
  filter_reason: string;
  occurred_at: string;
  received_at: string;
  metadata: Record<string, unknown>;
};

export type LeadStatusHistoryEntry = {
  id: string;
  lead_id: string;
  integration_id: string;
  event_id: string;
  from_status: LeadStatus | null;
  to_status: LeadStatus;
  occurred_at: string;
  received_at: string;
};

export type LeadPayoutHistoryEntry = {
  id: string;
  lead_id: string;
  integration_id: string;
  event_id: string;
  payout: number;
  currency: string | null;
  occurred_at: string;
  received_at: string;
};

export type LeadDetail = LeadProjection & {
  status_history: LeadStatusHistoryEntry[];
  payout_history: LeadPayoutHistoryEntry[];
  filter_logs: LeadFilterLog[];
};

export type LeadListFilters = {
  q?: string;
  status?: LeadStatus;
  campaign_id?: string;
  affiliate_id?: string;
  integration_id?: string;
  region?: string;
  country?: string;
  click_id?: string;
  external_lead_id?: string;
  from?: string;
  to?: string;
  page?: string | number;
  pageSize?: string | number;
};

export type LeadListQuery = {
  q: string | null;
  status: LeadStatus | null;
  campaign_id: string | null;
  affiliate_id: string | null;
  integration_id: string | null;
  region: string | null;
  country: string | null;
  click_id: string | null;
  external_lead_id: string | null;
  from: string | null;
  to: string | null;
  page: number;
  pageSize: number;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Strip characters that break PostgREST or/ilike filters. */
export function sanitizeLeadSearch(value: unknown): string {
  return String(value ?? '')
    .trim()
    .replace(/[%_,.()'"\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function parseOptionalIso(value: unknown, field: string):
  | { ok: true; value: string | null }
  | { ok: false; error: string } {
  if (value == null || value === '') return { ok: true, value: null };
  const raw = String(value).trim();
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) {
    return { ok: false, error: `${field} must be a valid ISO datetime.` };
  }
  return { ok: true, value: new Date(ms).toISOString() };
}

export function parseLeadListFilters(
  input: LeadListFilters | Record<string, unknown> | undefined,
): { ok: true; value: LeadListQuery } | { ok: false; error: string } {
  const data = (input ?? {}) as Record<string, unknown>;
  const pageParams = parsePageParams({
    page: data.page as string | number | null | undefined,
    pageSize: data.pageSize as string | number | null | undefined,
  });

  const statusRaw = data.status == null || data.status === ''
    ? null
    : String(data.status).trim();
  if (
    statusRaw &&
    !(LEAD_STATUSES as readonly string[]).includes(statusRaw)
  ) {
    return { ok: false, error: 'status filter is invalid.' };
  }

  const campaign_id =
    data.campaign_id == null || data.campaign_id === ''
      ? null
      : String(data.campaign_id).trim();
  if (campaign_id && !isUuid(campaign_id)) {
    return { ok: false, error: 'campaign_id must be a valid UUID.' };
  }

  const affiliate_id =
    data.affiliate_id == null || data.affiliate_id === ''
      ? null
      : String(data.affiliate_id).trim();
  if (affiliate_id && !isUuid(affiliate_id)) {
    return { ok: false, error: 'affiliate_id must be a valid UUID.' };
  }

  const integration_id =
    data.integration_id == null || data.integration_id === ''
      ? null
      : String(data.integration_id).trim();
  if (integration_id && !isUuid(integration_id)) {
    return { ok: false, error: 'integration_id must be a valid UUID.' };
  }

  const from = parseOptionalIso(data.from, 'from');
  if (!from.ok) return from;
  const to = parseOptionalIso(data.to, 'to');
  if (!to.ok) return to;
  if (from.value && to.value && Date.parse(from.value) > Date.parse(to.value)) {
    return { ok: false, error: 'from must be before to.' };
  }

  const q = sanitizeLeadSearch(data.q);
  const region = sanitizeLeadSearch(data.region) || null;
  const country = sanitizeLeadSearch(data.country).toUpperCase() || null;
  if (country && !/^[A-Z]{2}$/.test(country)) {
    return { ok: false, error: 'country must be an ISO-3166 alpha-2 code.' };
  }

  return {
    ok: true,
    value: {
      q: q || null,
      status: (statusRaw as LeadStatus | null) ?? null,
      campaign_id,
      affiliate_id,
      integration_id,
      region,
      country,
      click_id: sanitizeLeadSearch(data.click_id) || null,
      external_lead_id: sanitizeLeadSearch(data.external_lead_id) || null,
      from: from.value,
      to: to.value,
      page: pageParams.page,
      pageSize: pageParams.pageSize,
    },
  };
}

export function filterLeadsInMemory(
  leads: LeadProjection[],
  query: LeadListQuery,
): PageResult<LeadProjection> {
  const filtered = leads.filter((lead) => {
    if (query.status && lead.status !== query.status) return false;
    if (query.campaign_id && lead.campaign_id !== query.campaign_id) return false;
    if (query.affiliate_id && lead.affiliate_id !== query.affiliate_id) {
      return false;
    }
    if (query.integration_id && lead.integration_id !== query.integration_id) {
      return false;
    }
    if (query.region && (lead.region ?? '').toLowerCase() !== query.region.toLowerCase()) {
      return false;
    }
    if (query.country && (lead.country ?? '').toUpperCase() !== query.country) {
      return false;
    }
    if (
      query.external_lead_id &&
      !lead.external_lead_id.toLowerCase().includes(query.external_lead_id.toLowerCase())
    ) {
      return false;
    }
    if (
      query.click_id &&
      String(lead.tracking.click_id ?? '')
        .toLowerCase()
        .indexOf(query.click_id.toLowerCase()) < 0
    ) {
      return false;
    }
    if (query.from) {
      const ts = lead.source_occurred_at ?? lead.created_at;
      if (Date.parse(ts) < Date.parse(query.from)) return false;
    }
    if (query.to) {
      const ts = lead.source_occurred_at ?? lead.created_at;
      if (Date.parse(ts) > Date.parse(query.to)) return false;
    }
    if (query.q) {
      const haystack = [
        lead.id,
        lead.external_lead_id,
        lead.campaign_external_id,
        lead.affiliate_external_id,
        lead.region,
        lead.country,
        lead.filter_reason,
        lead.tracking.click_id,
        lead.tracking.subid,
        lead.tracking.subid1,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query.q.toLowerCase())) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    const aTs = Date.parse(a.source_occurred_at ?? a.created_at);
    const bTs = Date.parse(b.source_occurred_at ?? b.created_at);
    return bTs - aTs;
  });

  return paginateArray(filtered, {
    page: query.page,
    pageSize: query.pageSize,
  });
}

/** Render dynamic JSON keys safely for admin UI (stringify nested values). */
export function safeDynamicFieldEntries(
  fields: Record<string, unknown>,
): Array<{ key: string; value: string }> {
  return Object.keys(fields)
    .sort((a, b) => a.localeCompare(b))
    .map((key) => {
      const raw = fields[key];
      if (raw == null) return { key, value: '' };
      if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') {
        return { key, value: String(raw) };
      }
      try {
        return { key, value: JSON.stringify(raw) };
      } catch {
        return { key, value: '[unserializable]' };
      }
    });
}

export function trackingSummary(tracking: LeadTracking): string {
  const parts = [
    tracking.click_id ? `click=${tracking.click_id}` : null,
    tracking.rotator_id ? `rotator=${tracking.rotator_id}` : null,
    tracking.destination_id ? `dest=${tracking.destination_id}` : null,
    tracking.subid ? `subid=${tracking.subid}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : '—';
}

export function assertNoAffiliateLeadApiPath(pathname: string): boolean {
  const path = pathname.toLowerCase();
  // Affiliate apps must never expose lead row APIs.
  if (path.includes('/affiliate') && path.includes('/lead')) return false;
  return true;
}
