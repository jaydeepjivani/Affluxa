import { validateDestinationUrl } from './landing-pages';
import { LEAD_STATUSES, type LeadStatus } from './lead-projection';

export const POSTBACK_EVENTS = [
  'lead.accepted',
  'lead.sold',
  'lead.filtered',
  'lead.rejected',
  'lead.payout_updated',
  'lead.status_changed',
] as const;
export type PostbackEvent = (typeof POSTBACK_EVENTS)[number];

/** Lead statuses a postback may be limited to. Empty means every status. */
export const POSTBACK_LEAD_STATUSES = LEAD_STATUSES;
export type PostbackLeadStatus = LeadStatus;

export const POSTBACK_MACROS = [
  '{click_id}',
  '{affiliate_id}',
  '{campaign_id}',
  '{external_lead_id}',
  '{status}',
  '{payout}',
  '{currency}',
  '{sub1}',
  '{sub2}',
  '{sub3}',
  '{sub4}',
  '{sub5}',
  '{event_id}',
  '{timestamp}',
] as const;

export const POSTBACK_STATUSES = ['active', 'disabled'] as const;
export type PostbackStatus = (typeof POSTBACK_STATUSES)[number];

export type PostbackConfig = {
  id: string;
  affiliate_id: string;
  campaign_id: string | null;
  name: string;
  status: PostbackStatus;
  url_template: string;
  fire_on: PostbackEvent[];
  /** When non-empty, the postback fires only if the lead status is in this list. */
  fire_on_status: LeadStatus[];
  http_method: 'GET' | 'POST';
  secret_header_name: string | null;
  has_secret: boolean;
  created_at: string;
  updated_at: string;
};

export type PostbackConfigWriteInput = {
  affiliate_id: string;
  campaign_id: string | null;
  name: string;
  status: PostbackStatus;
  url_template: string;
  fire_on: PostbackEvent[];
  fire_on_status: LeadStatus[];
  http_method: 'GET' | 'POST';
  secret_header_name: string | null;
  secret_value: string | null;
};

export type PostbackLog = {
  id: string;
  postback_config_id: string;
  affiliate_id: string;
  event_id: string;
  event_type: PostbackEvent;
  /** Lead status used for the fire_on_status gate. Null on attempts recorded before the column existed. */
  lead_status?: string | null;
  external_lead_id: string | null;
  attempt: number;
  idempotency_key: string;
  request_url_redacted: string;
  request_method: 'GET' | 'POST';
  response_status: number | null;
  response_body_redacted: string | null;
  latency_ms: number | null;
  outcome: 'success' | 'failed' | 'skipped' | 'duplicate';
  error_message: string | null;
  created_at: string;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SECRET_PATTERNS = [
  /secret/i,
  /token/i,
  /password/i,
  /api[_-]?key/i,
  /authorization/i,
];

function parseTokenList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((part) => String(part).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
  }
  return [];
}

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function normalizeOptionalText(value: unknown): string | null {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Validate postback URL template: https, no private hosts, macros allowed as path/query tokens. */
export function validatePostbackUrlTemplate(
  value: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  const raw = String(value ?? '').trim();
  if (!raw) return { ok: false, error: 'url_template is required.' };
  if (raw.length > 2048) {
    return { ok: false, error: 'url_template must be at most 2048 characters.' };
  }

  // Replace macros with placeholder tokens so URL() can parse.
  const placeholder = 'macro';
  const substituted = raw.replace(/\{[a-z0-9_]+\}/gi, placeholder);
  const validated = validateDestinationUrl(substituted);
  if (!validated.ok) {
    return {
      ok: false,
      error: validated.error.replace(/^destination_url/, 'url_template'),
    };
  }

  // Reject credential-like query keys and macros in hostname (SSRF via macro expansion).
  const hostMatch = raw.match(/^https:\/\/([^/?#]+)/i);
  if (hostMatch && /\{[a-z0-9_]+\}/i.test(hostMatch[1])) {
    return {
      ok: false,
      error: 'url_template hostname must not contain macros.',
    };
  }
  try {
    const url = new URL(substituted);
    for (const key of url.searchParams.keys()) {
      if (SECRET_PATTERNS.some((re) => re.test(key))) {
        return {
          ok: false,
          error: 'url_template must not embed secret-like query parameter names.',
        };
      }
    }
  } catch {
    return { ok: false, error: 'url_template must be a valid absolute URL.' };
  }

  return { ok: true, value: raw };
}

/** Re-validate a fully rendered postback URL immediately before network I/O. */
export function assertSafePostbackRequestUrl(
  value: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  const validated = validateDestinationUrl(value);
  if (!validated.ok) {
    return {
      ok: false,
      error: validated.error.replace(/^destination_url/, 'request_url'),
    };
  }
  return validated;
}

export function validatePostbackConfigWrite(
  input: unknown,
): { ok: true; value: PostbackConfigWriteInput } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Postback payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const affiliate_id = String(data.affiliate_id ?? '').trim();
  if (!isUuid(affiliate_id)) {
    return { ok: false, error: 'affiliate_id must be a valid UUID.' };
  }

  const campaignRaw = normalizeOptionalText(data.campaign_id);
  if (campaignRaw && !isUuid(campaignRaw)) {
    return { ok: false, error: 'campaign_id must be a valid UUID.' };
  }

  const name = String(data.name ?? '').trim();
  if (!name) return { ok: false, error: 'name is required.' };
  if (name.length > 200) return { ok: false, error: 'name must be at most 200 characters.' };

  const status = String(data.status ?? 'active').trim() as PostbackStatus;
  if (!(POSTBACK_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, error: 'status is invalid.' };
  }

  const url = validatePostbackUrlTemplate(data.url_template);
  if (!url.ok) return url;

  const fire_on = parseTokenList(data.fire_on) as PostbackEvent[];
  if (fire_on.length === 0) {
    return { ok: false, error: 'fire_on must include at least one event.' };
  }
  for (const event of fire_on) {
    if (!(POSTBACK_EVENTS as readonly string[]).includes(event)) {
      return { ok: false, error: `Unsupported fire_on event: ${event}` };
    }
  }

  const fire_on_status = parseTokenList(data.fire_on_status) as LeadStatus[];
  for (const status of fire_on_status) {
    if (!(LEAD_STATUSES as readonly string[]).includes(status)) {
      return { ok: false, error: `Unsupported lead status: ${status}` };
    }
  }

  const http_method = String(data.http_method ?? 'GET').toUpperCase();
  if (http_method !== 'GET' && http_method !== 'POST') {
    return { ok: false, error: 'http_method must be GET or POST.' };
  }

  const secret_header_name = normalizeOptionalText(data.secret_header_name);
  if (secret_header_name && secret_header_name.length > 100) {
    return { ok: false, error: 'secret_header_name is too long.' };
  }
  const secret_value = normalizeOptionalText(data.secret_value);
  if (secret_value && secret_value.length > 500) {
    return { ok: false, error: 'secret_value is too long.' };
  }

  return {
    ok: true,
    value: {
      affiliate_id,
      campaign_id: campaignRaw,
      name,
      status,
      url_template: url.value,
      fire_on: [...new Set(fire_on)],
      fire_on_status: [...new Set(fire_on_status)],
      http_method,
      secret_header_name,
      secret_value,
    },
  };
}

export type PostbackMacroContext = {
  click_id?: string | null;
  affiliate_id?: string | null;
  campaign_id?: string | null;
  external_lead_id?: string | null;
  status?: string | null;
  payout?: number | null;
  currency?: string | null;
  sub1?: string | null;
  sub2?: string | null;
  sub3?: string | null;
  sub4?: string | null;
  sub5?: string | null;
  event_id?: string | null;
  timestamp?: string | null;
};

export function renderPostbackUrl(
  template: string,
  context: PostbackMacroContext,
): string {
  const map: Record<string, string> = {
    '{click_id}': encodeURIComponent(String(context.click_id ?? '')),
    '{affiliate_id}': encodeURIComponent(String(context.affiliate_id ?? '')),
    '{campaign_id}': encodeURIComponent(String(context.campaign_id ?? '')),
    '{external_lead_id}': encodeURIComponent(String(context.external_lead_id ?? '')),
    '{status}': encodeURIComponent(String(context.status ?? '')),
    '{payout}': encodeURIComponent(
      context.payout == null ? '' : String(context.payout),
    ),
    '{currency}': encodeURIComponent(String(context.currency ?? '')),
    '{sub1}': encodeURIComponent(String(context.sub1 ?? '')),
    '{sub2}': encodeURIComponent(String(context.sub2 ?? '')),
    '{sub3}': encodeURIComponent(String(context.sub3 ?? '')),
    '{sub4}': encodeURIComponent(String(context.sub4 ?? '')),
    '{sub5}': encodeURIComponent(String(context.sub5 ?? '')),
    '{event_id}': encodeURIComponent(String(context.event_id ?? '')),
    '{timestamp}': encodeURIComponent(String(context.timestamp ?? '')),
  };

  let out = template;
  for (const [macro, value] of Object.entries(map)) {
    out = out.split(macro).join(value);
  }
  return out;
}

/** Redact secrets and common sensitive query values for logs. */
export function redactPostbackUrl(urlString: string): string {
  try {
    const url = new URL(urlString);
    for (const key of [...url.searchParams.keys()]) {
      if (SECRET_PATTERNS.some((re) => re.test(key))) {
        url.searchParams.set(key, '[REDACTED]');
      }
    }
    return url.toString();
  } catch {
    return '[invalid-url]';
  }
}

export function redactPostbackConfig<T extends { has_secret?: boolean; secret_value?: string | null }>(
  config: T,
): Omit<T, 'secret_value'> {
  const { secret_value: _secret, ...rest } = config as T & {
    secret_value?: string | null;
  };
  return rest;
}

export function buildPostbackIdempotencyKey(input: {
  postback_config_id: string;
  event_id: string;
  attempt: number;
}): string {
  return `${input.postback_config_id}:${input.event_id}:${input.attempt}`;
}

export type PostbackDispatchPlan = {
  should_fire: boolean;
  reason?: string;
  idempotency_key: string;
  request_url: string;
  request_url_redacted: string;
};

export function planPostbackDispatch(input: {
  config: Pick<
    PostbackConfig,
    'id' | 'status' | 'url_template' | 'fire_on' | 'http_method'
  > & { fire_on_status?: readonly string[] | null };
  event_type: PostbackEvent;
  event_id: string;
  attempt: number;
  context: PostbackMacroContext;
  already_succeeded: boolean;
}): PostbackDispatchPlan {
  const idempotency_key = buildPostbackIdempotencyKey({
    postback_config_id: input.config.id,
    event_id: input.event_id,
    attempt: input.attempt,
  });

  if (input.config.status !== 'active') {
    return {
      should_fire: false,
      reason: 'disabled',
      idempotency_key,
      request_url: '',
      request_url_redacted: '',
    };
  }
  if (!input.config.fire_on.includes(input.event_type)) {
    return {
      should_fire: false,
      reason: 'event_not_configured',
      idempotency_key,
      request_url: '',
      request_url_redacted: '',
    };
  }
  const allowedStatuses = input.config.fire_on_status ?? [];
  if (allowedStatuses.length > 0) {
    const leadStatus = String(input.context.status ?? '').trim();
    if (!allowedStatuses.includes(leadStatus)) {
      return {
        should_fire: false,
        reason: 'status_not_configured',
        idempotency_key,
        request_url: '',
        request_url_redacted: '',
      };
    }
  }
  if (input.already_succeeded) {
    return {
      should_fire: false,
      reason: 'duplicate',
      idempotency_key,
      request_url: '',
      request_url_redacted: '',
    };
  }

  const request_url = renderPostbackUrl(input.config.url_template, input.context);
  const safe = assertSafePostbackRequestUrl(request_url);
  if (!safe.ok) {
    return {
      should_fire: false,
      reason: `unsafe_url:${safe.error}`,
      idempotency_key,
      request_url: '',
      request_url_redacted: '[blocked-unsafe-url]',
    };
  }
  return {
    should_fire: true,
    idempotency_key,
    request_url: safe.value,
    request_url_redacted: redactPostbackUrl(safe.value),
  };
}
