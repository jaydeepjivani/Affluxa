/** M06.1/M06.6 — GREEN-API adapter (server-side only). */

import { createHash, timingSafeEqual } from 'node:crypto';
import { redactForIntegrationLog } from './integration-redaction';
import type { GreenApiClient, GreenApiSendResult } from './whatsapp-queue';

export type GreenApiConfig = {
  apiUrl: string;
  instanceId: string;
  apiToken: string;
  /** Optional fetch for tests. */
  fetchImpl?: typeof fetch;
};

function chatIdFromE164(phoneE164: string): string {
  const digits = phoneE164.replace(/\D/g, '');
  return `${digits}@c.us`;
}

export function createGreenApiClient(config: GreenApiConfig): GreenApiClient {
  const fetchImpl = config.fetchImpl ?? fetch;
  const base = `${config.apiUrl.replace(/\/+$/, '')}/waInstance${config.instanceId}`;

  return {
    async testConnection() {
      try {
        const url = `${base}/getStateInstance/${config.apiToken}`;
        const res = await fetchImpl(url, { method: 'GET' });
        if (!res.ok) {
          return {
            ok: false as const,
            status: 'error' as const,
            error: `connection_test_http_${res.status}`,
          };
        }
        const body = (await res.json().catch(() => ({}))) as {
          stateInstance?: string;
        };
        if (String(body.stateInstance ?? '').toLowerCase() === 'authorized') {
          return { ok: true as const, status: 'connected' as const };
        }
        return {
          ok: false as const,
          status: 'disconnected' as const,
          error: `state_${body.stateInstance ?? 'unknown'}`,
        };
      } catch (error) {
        return {
          ok: false as const,
          status: 'error' as const,
          error: error instanceof Error ? error.message : 'connection_failed',
        };
      }
    },

    async sendText(input): Promise<GreenApiSendResult> {
      try {
        const url = `${base}/sendMessage/${config.apiToken}`;
        const res = await fetchImpl(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            chatId: chatIdFromE164(input.phoneE164),
            message: input.message,
          }),
        });
        const raw = await res.json().catch(() => ({}));
        const redacted = redactForIntegrationLog(raw);

        if (!res.ok) {
          return {
            ok: false,
            error: `send_http_${res.status}`,
            retryable: res.status >= 500 || res.status === 429,
            raw_redacted: redacted,
          };
        }

        const provider_message_id = String(
          (raw as { idMessage?: string }).idMessage ?? '',
        ).trim();
        if (!provider_message_id) {
          return {
            ok: false,
            error: 'missing_provider_message_id',
            retryable: true,
            raw_redacted: redacted,
          };
        }

        return {
          ok: true,
          provider_message_id,
          acceptance: 'accepted',
          raw_redacted: redacted,
        };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : 'send_failed',
          retryable: true,
          raw_redacted: { error: 'network_error' },
        };
      }
    },
  };
}

export function hashWebhookSecret(secret: string): string {
  return createHash('sha256').update(secret, 'utf8').digest('hex');
}

/**
 * Authenticate GREEN-API webhook callbacks.
 * GREEN-API sends `webhookUrlToken` in the `Authorization` header (raw token or
 * `Bearer <token>`). Legacy `X-Green-Api-Secret` is still accepted.
 */
export function verifyGreenApiWebhookSecret(
  provided: string | null | undefined,
  expectedHash: string | null | undefined,
): boolean {
  if (!provided || !expectedHash) return false;
  const providedHash = hashWebhookSecret(provided.trim());
  try {
    const a = Buffer.from(providedHash, 'utf8');
    const b = Buffer.from(expectedHash, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Build the Affluxa webhook URL GREEN-API should call. */
export function buildGreenApiWebhookUrl(publicAppUrl: string): string {
  const base = publicAppUrl.trim().replace(/\/+$/, '');
  return `${base}/api/webhooks/green-api`;
}

/** Authorization header value to configure as GREEN-API `webhookUrlToken`. */
export function buildGreenApiWebhookAuthorizationHeader(token: string): string {
  return `Authorization: ${token.trim()}`;
}

/** Extract webhook auth token from inbound GREEN-API headers. */
export function extractWebhookSecret(
  headers: Headers | Record<string, string | null | undefined>,
): string | null {
  const get = (name: string): string | null => {
    if (headers instanceof Headers) {
      return headers.get(name);
    }
    const found = Object.entries(headers).find(
      ([k]) => k.toLowerCase() === name.toLowerCase(),
    );
    return found?.[1] ?? null;
  };

  const direct = get('x-green-api-secret');
  if (direct) return direct.trim();
  const auth = get('authorization');
  if (!auth) return null;
  if (/^Bearer\s+/i.test(auth)) {
    return auth.replace(/^Bearer\s+/i, '').trim();
  }
  // GREEN-API webhookUrlToken is sent as the raw Authorization header value.
  return auth.trim();
}
