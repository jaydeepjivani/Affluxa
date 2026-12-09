export const LANDING_PAGE_STATUSES = [
  'draft',
  'approved',
  'disabled',
  'unhealthy',
] as const;
export type LandingPageStatus = (typeof LANDING_PAGE_STATUSES)[number];

export const LANDING_HEALTH_STATUSES = [
  'unknown',
  'healthy',
  'degraded',
  'down',
] as const;
export type LandingHealthStatus = (typeof LANDING_HEALTH_STATUSES)[number];

export type LandingPageRecord = {
  id: string;
  campaign_id: string;
  label: string;
  destination_url: string;
  status: LandingPageStatus;
  labels: string[];
  health_status: LandingHealthStatus;
  health_checked_at: string | null;
  health_notes: string;
  external_landing_page_id: string | null;
  /** 9-digit public code forwarded on clicks. */
  short_code?: string | null;
  created_at: string;
  updated_at: string;
};

export type LandingPageWriteInput = {
  campaign_id: string;
  label: string;
  destination_url: string;
  status: LandingPageStatus;
  labels: string[];
  health_status: LandingHealthStatus;
  health_checked_at: string | null;
  health_notes: string;
  external_landing_page_id: string | null;
};

export type LandingPageValidation =
  | { ok: true; value: LandingPageWriteInput }
  | { ok: false; error: string };

const BLOCKED_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  'metadata.google.internal',
]);

function normalizeOptionalText(value: unknown): string | null {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (BLOCKED_HOSTS.has(host)) return true;
  if (host.endsWith('.localhost') || host.endsWith('.local')) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  }
  return false;
}

/** Validate destination URLs used for redirects/assignments (https-only, no SSRF targets). Postbacks pass allowHttp. */
export function validateDestinationUrl(
  value: unknown,
  options?: { allowHttp?: boolean },
): { ok: true; value: string } | { ok: false; error: string } {
  const raw = String(value ?? '').trim();
  if (!raw) return { ok: false, error: 'destination_url is required.' };
  if (raw.length > 2048) {
    return { ok: false, error: 'destination_url must be at most 2048 characters.' };
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: 'destination_url must be a valid absolute URL.' };
  }

  const allowHttp = options?.allowHttp === true;
  if (url.protocol !== 'https:' && !(allowHttp && url.protocol === 'http:')) {
    return {
      ok: false,
      error: allowHttp ? 'destination_url must use http or https.' : 'destination_url must use https.',
    };
  }
  if (url.username || url.password) {
    return { ok: false, error: 'destination_url must not include credentials.' };
  }
  if (!url.hostname) {
    return { ok: false, error: 'destination_url hostname is required.' };
  }
  if (isPrivateOrLocalHostname(url.hostname)) {
    return {
      ok: false,
      error: 'destination_url must not target private/local hosts.',
    };
  }

  return { ok: true, value: url.toString() };
}

function parseLabels(value: unknown): { ok: true; value: string[] } | { ok: false; error: string } {
  if (value == null || value === '') return { ok: true, value: [] };
  let raw: unknown[] = [];
  if (typeof value === 'string') {
    raw = value
      .split(/[,]+/)
      .map((part) => part.trim())
      .filter(Boolean);
  } else if (Array.isArray(value)) {
    raw = value;
  } else {
    return { ok: false, error: 'labels must be an array or comma-separated list.' };
  }
  const labels: string[] = [];
  for (const item of raw) {
    const label = String(item).trim();
    if (!label) continue;
    if (label.length > 40) {
      return { ok: false, error: 'each label must be at most 40 characters.' };
    }
    if (!labels.includes(label)) labels.push(label);
  }
  if (labels.length > 20) {
    return { ok: false, error: 'at most 20 labels are allowed.' };
  }
  return { ok: true, value: labels };
}

export function sanitizeLandingPageSearch(value: string): string {
  return value.replace(/[%_,.()]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function validateLandingPageWrite(input: unknown): LandingPageValidation {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Landing page payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const campaign_id = String(data.campaign_id ?? '').trim();
  if (!isUuid(campaign_id)) {
    return { ok: false, error: 'campaign_id must be a valid UUID.' };
  }

  const label = String(data.label ?? '').trim();
  if (!label) return { ok: false, error: 'label is required.' };
  if (label.length > 200) {
    return { ok: false, error: 'label must be at most 200 characters.' };
  }

  const destination = validateDestinationUrl(data.destination_url);
  if (!destination.ok) return destination;

  const status = String(data.status ?? 'draft');
  if (!(LANDING_PAGE_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, error: 'status is invalid.' };
  }

  const health_status = String(data.health_status ?? 'unknown');
  if (!(LANDING_HEALTH_STATUSES as readonly string[]).includes(health_status)) {
    return { ok: false, error: 'health_status is invalid.' };
  }

  // Only approved destinations may be used for live assignment (status gate).
  if (status === 'approved' && health_status === 'down') {
    return {
      ok: false,
      error: 'cannot approve a landing page marked health_status=down.',
    };
  }

  const labels = parseLabels(data.labels);
  if (!labels.ok) return labels;

  const health_notes = String(data.health_notes ?? '');
  if (health_notes.length > 2000) {
    return { ok: false, error: 'health_notes must be at most 2000 characters.' };
  }

  const health_checked_at = normalizeOptionalText(data.health_checked_at);
  if (health_checked_at && Number.isNaN(Date.parse(health_checked_at))) {
    return { ok: false, error: 'health_checked_at must be a valid ISO datetime.' };
  }

  return {
    ok: true,
    value: {
      campaign_id,
      label,
      destination_url: destination.value,
      status: status as LandingPageStatus,
      labels: labels.value,
      health_status: health_status as LandingHealthStatus,
      health_checked_at: health_checked_at
        ? new Date(health_checked_at).toISOString()
        : null,
      health_notes,
      external_landing_page_id: normalizeOptionalText(data.external_landing_page_id),
    },
  };
}

export function isAssignableLandingPage(page: {
  status: LandingPageStatus;
  health_status: LandingHealthStatus;
}): boolean {
  return page.status === 'approved' && page.health_status !== 'down';
}
