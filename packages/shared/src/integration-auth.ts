import { createHmac, timingSafeEqual, randomBytes, createHash } from 'node:crypto';

/** Maximum accepted clock skew for X-Request-Timestamp (seconds). */
export const INTEGRATION_TIMESTAMP_SKEW_SECONDS = 300;

/** Default replay ID retention window (seconds). */
export const INTEGRATION_REPLAY_TTL_SECONDS = 900;

export type IntegrationAuthHeaders = {
  keyId: string;
  timestamp: string;
  requestId: string;
  signature: string;
  idempotencyKey?: string;
};

export type AuthVerifyOk = {
  ok: true;
  keyId: string;
  requestId: string;
  timestamp: number;
  idempotencyKey?: string;
};

export type AuthVerifyFail = {
  ok: false;
  error: string;
  status: 401 | 403 | 400;
};

export function generateIntegrationSecret(): string {
  return `affluxa_sk_${randomBytes(32).toString('base64url')}`;
}

export function generateKeyId(): string {
  return `ik_${randomBytes(12).toString('hex')}`;
}

export function hashIntegrationSecret(secret: string): string {
  return createHash('sha256').update(secret, 'utf8').digest('hex');
}

/**
 * Canonical signing string: `${timestamp}.${requestId}.${rawBody}`
 * Signature: hex(HMAC-SHA256(secret, signingString))
 */
export function buildSigningString(
  timestamp: string | number,
  requestId: string,
  rawBody: string,
): string {
  return `${timestamp}.${requestId}.${rawBody}`;
}

export function signIntegrationRequest(
  secret: string,
  timestamp: string | number,
  requestId: string,
  rawBody: string,
): string {
  const payload = buildSigningString(timestamp, requestId, rawBody);
  return createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
}

export function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    if (ba.length === 0 || ba.length !== bb.length) return false;
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

export function parseAuthHeaders(
  headers: Headers | Record<string, string | null | undefined>,
): { ok: true; value: IntegrationAuthHeaders } | { ok: false; error: string; status: 401 } {
  const get = (name: string): string => {
    if (typeof (headers as Headers).get === 'function') {
      return String((headers as Headers).get(name) ?? '').trim();
    }
    const record = headers as Record<string, string | null | undefined>;
    const direct = record[name] ?? record[name.toLowerCase()];
    return String(direct ?? '').trim();
  };

  const keyId = get('x-integration-key');
  const timestamp = get('x-request-timestamp');
  const requestId = get('x-request-id');
  const signature = get('x-signature');
  const idempotencyKey = get('idempotency-key') || undefined;

  if (!keyId || !timestamp || !requestId || !signature) {
    return {
      ok: false,
      error: 'Missing required authentication headers.',
      status: 401,
    };
  }

  return {
    ok: true,
    value: { keyId, timestamp, requestId, signature, idempotencyKey },
  };
}

export function verifyTimestamp(
  timestampRaw: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  skewSeconds = INTEGRATION_TIMESTAMP_SKEW_SECONDS,
): AuthVerifyFail | { ok: true; timestamp: number } {
  if (!/^\d+$/.test(timestampRaw)) {
    return { ok: false, error: 'Invalid request timestamp.', status: 401 };
  }
  const timestamp = Number(timestampRaw);
  if (!Number.isFinite(timestamp)) {
    return { ok: false, error: 'Invalid request timestamp.', status: 401 };
  }
  if (Math.abs(nowSeconds - timestamp) > skewSeconds) {
    return { ok: false, error: 'Request timestamp outside allowed window.', status: 401 };
  }
  return { ok: true, timestamp };
}

export function verifyIntegrationSignature(input: {
  secret: string;
  timestamp: string | number;
  requestId: string;
  rawBody: string;
  signature: string;
}): boolean {
  const expected = signIntegrationRequest(
    input.secret,
    input.timestamp,
    input.requestId,
    input.rawBody,
  );
  return safeEqualHex(expected, input.signature.toLowerCase());
}

export type IntegrationAuthMode = 'hmac' | 'bearer';

/** Longest accepted bearer secret. Issued secrets are far shorter. */
const BEARER_TOKEN_MAX_LENGTH = 256;

function headerValue(
  headers: Headers | Record<string, string | null | undefined>,
  name: string,
): string {
  if (typeof (headers as Headers).get === 'function') {
    return String((headers as Headers).get(name) ?? '').trim();
  }
  const record = headers as Record<string, string | null | undefined>;
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(record)) {
    if (key.toLowerCase() === target && value != null) return String(value).trim();
  }
  return '';
}

/**
 * Version 2 credential: `Authorization: Bearer <integration secret>`.
 * The secret is the same value issued for v1 HMAC (`affluxa_sk_…`).
 */
export function parseBearerToken(
  headers: Headers | Record<string, string | null | undefined>,
): { ok: true; token: string } | AuthVerifyFail {
  const raw = headerValue(headers, 'authorization');
  const match = /^Bearer\s+(\S+)$/i.exec(raw);
  if (!match?.[1] || match[1].length > BEARER_TOKEN_MAX_LENGTH) {
    return { ok: false, error: 'Missing authorization header.', status: 401 };
  }
  return { ok: true, token: match[1] };
}

export function readBearerRequestId(
  headers: Headers | Record<string, string | null | undefined>,
): string {
  return headerValue(headers, 'x-request-id');
}

/**
 * Header pass for v2: bearer secret plus the same timestamp window as v1.
 * Key lookup, revocation, and replay stay in the ingest store.
 */
export function authenticateIntegrationBearer(input: {
  headers: Headers | Record<string, string | null | undefined>;
  nowSeconds?: number;
}): AuthVerifyFail | { ok: true; token: string; timestamp: number; requestId: string } {
  const parsed = parseBearerToken(input.headers);
  if (!parsed.ok) return parsed;

  const timestampRaw = headerValue(input.headers, 'x-request-timestamp');
  const ts = verifyTimestamp(timestampRaw, input.nowSeconds);
  if (!ts.ok) return ts;

  return {
    ok: true,
    token: parsed.token,
    timestamp: ts.timestamp,
    requestId: readBearerRequestId(input.headers),
  };
}

export function authenticateIntegrationRequest(input: {
  headers: Headers | Record<string, string | null | undefined>;
  rawBody: string;
  secret: string | null;
  keyActive: boolean;
  integrationActive: boolean;
  nowSeconds?: number;
  alreadySeenRequestId?: boolean;
}): AuthVerifyOk | AuthVerifyFail {
  const parsed = parseAuthHeaders(input.headers);
  if (!parsed.ok) return parsed;

  if (!input.secret || !input.keyActive) {
    return { ok: false, error: 'Invalid or revoked integration key.', status: 401 };
  }
  if (!input.integrationActive) {
    return { ok: false, error: 'Integration is inactive.', status: 403 };
  }

  const ts = verifyTimestamp(parsed.value.timestamp, input.nowSeconds);
  if (!ts.ok) return ts;

  if (input.alreadySeenRequestId) {
    return { ok: false, error: 'Replay detected for request ID.', status: 401 };
  }

  const valid = verifyIntegrationSignature({
    secret: input.secret,
    timestamp: parsed.value.timestamp,
    requestId: parsed.value.requestId,
    rawBody: input.rawBody,
    signature: parsed.value.signature,
  });
  if (!valid) {
    return { ok: false, error: 'Invalid signature.', status: 401 };
  }

  return {
    ok: true,
    keyId: parsed.value.keyId,
    requestId: parsed.value.requestId,
    timestamp: ts.timestamp,
    idempotencyKey: parsed.value.idempotencyKey,
  };
}
