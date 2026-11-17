/** M06.1 — GREEN-API settings contracts (secrets never returned to clients). */

export const WHATSAPP_CONNECTION_STATUSES = [
  'unknown',
  'connected',
  'disconnected',
  'error',
] as const;
export type WhatsAppConnectionStatus = (typeof WHATSAPP_CONNECTION_STATUSES)[number];

export type WhatsAppSettingsPublic = {
  id: string;
  instance_id: string;
  api_url: string;
  /** True when a token is stored; plaintext never included. */
  has_token: boolean;
  token_last4: string | null;
  /** True when webhook secret hash is configured. */
  has_webhook_secret: boolean;
  connection_status: WhatsAppConnectionStatus;
  last_tested_at: string | null;
  last_error_redacted: string | null;
  is_enabled: boolean;
  updated_at: string;
};

export type WhatsAppSettingsWrite = {
  instance_id: string;
  api_url: string;
  /** Optional new token; omit/null to keep existing. */
  api_token?: string | null;
  /** Optional webhook shared secret for callbacks. */
  webhook_secret?: string | null;
  is_enabled: boolean;
};

export type WhatsAppSettingsValidation =
  | { ok: true; value: WhatsAppSettingsWrite }
  | { ok: false; error: string };

const API_URL_RE = /^https:\/\/[a-z0-9.-]+(?::\d+)?(?:\/.*)?$/i;

export function validateWhatsAppSettingsWrite(
  input: unknown,
): WhatsAppSettingsValidation {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'WhatsApp settings payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const instance_id = String(data.instance_id ?? '').trim();
  const api_url = String(data.api_url ?? '').trim();
  const is_enabled = Boolean(data.is_enabled);

  if (!instance_id || instance_id.length > 128) {
    return { ok: false, error: 'instance_id is required (max 128 chars).' };
  }
  if (!API_URL_RE.test(api_url)) {
    return { ok: false, error: 'api_url must be an https URL.' };
  }

  let api_token: string | null | undefined;
  if ('api_token' in data) {
    if (data.api_token == null || data.api_token === '') {
      api_token = null;
    } else {
      api_token = String(data.api_token).trim();
      if (api_token.length < 8 || api_token.length > 512) {
        return { ok: false, error: 'api_token length is invalid.' };
      }
    }
  }

  let webhook_secret: string | null | undefined;
  if ('webhook_secret' in data) {
    if (data.webhook_secret == null || data.webhook_secret === '') {
      webhook_secret = null;
    } else {
      webhook_secret = String(data.webhook_secret).trim();
      if (webhook_secret.length < 8 || webhook_secret.length > 256) {
        return { ok: false, error: 'webhook_secret length is invalid.' };
      }
    }
  }

  return {
    ok: true,
    value: {
      instance_id,
      api_url: api_url.replace(/\/+$/, ''),
      api_token,
      webhook_secret,
      is_enabled,
    },
  };
}

/** Public projection — never includes encrypted token or webhook secret. */
export function toWhatsAppSettingsPublic(row: {
  id: string;
  instance_id: string;
  api_url: string;
  token_encrypted?: string | null;
  token_last4?: string | null;
  webhook_secret_hash?: string | null;
  connection_status: WhatsAppConnectionStatus;
  last_tested_at?: string | null;
  last_error_redacted?: string | null;
  is_enabled: boolean;
  updated_at: string;
}): WhatsAppSettingsPublic {
  return {
    id: row.id,
    instance_id: row.instance_id,
    api_url: row.api_url,
    has_token: Boolean(row.token_encrypted),
    token_last4: row.token_last4 ?? null,
    has_webhook_secret: Boolean(row.webhook_secret_hash),
    connection_status: row.connection_status,
    last_tested_at: row.last_tested_at ?? null,
    last_error_redacted: row.last_error_redacted ?? null,
    is_enabled: row.is_enabled,
    updated_at: row.updated_at,
  };
}

export function maskPhoneForLog(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '***';
  return `***${digits.slice(-4)}`;
}
