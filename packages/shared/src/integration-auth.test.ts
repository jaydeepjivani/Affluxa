import { describe, expect, it } from 'vitest';
import {
  authenticateIntegrationBearer,
  authenticateIntegrationRequest,
  generateIntegrationSecret,
  generateKeyId,
  hashIntegrationSecret,
  parseBearerToken,
  signIntegrationRequest,
  verifyTimestamp,
} from './integration-auth';

describe('integration-auth', () => {
  it('signs and authenticates a valid request', () => {
    const secret = generateIntegrationSecret();
    const keyId = generateKeyId();
    const requestId = 'req_1';
    const timestamp = String(Math.floor(Date.now() / 1000));
    const rawBody = '{"ok":true}';
    const signature = signIntegrationRequest(secret, timestamp, requestId, rawBody);

    const result = authenticateIntegrationRequest({
      headers: {
        'x-integration-key': keyId,
        'x-request-timestamp': timestamp,
        'x-request-id': requestId,
        'x-signature': signature,
      },
      rawBody,
      secret,
      keyActive: true,
      integrationActive: true,
    });
    expect(result.ok).toBe(true);
  });

  it('rejects tampered body signatures', () => {
    const secret = generateIntegrationSecret();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = signIntegrationRequest(secret, timestamp, 'req_2', '{"a":1}');
    const result = authenticateIntegrationRequest({
      headers: {
        'x-integration-key': 'ik_x',
        'x-request-timestamp': timestamp,
        'x-request-id': 'req_2',
        'x-signature': signature,
      },
      rawBody: '{"a":2}',
      secret,
      keyActive: true,
      integrationActive: true,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(401);
  });

  it('rejects stale timestamps and replayed request IDs', () => {
    const stale = verifyTimestamp(String(Math.floor(Date.now() / 1000) - 10_000));
    expect(stale.ok).toBe(false);

    const secret = generateIntegrationSecret();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const rawBody = '{}';
    const signature = signIntegrationRequest(secret, timestamp, 'req_3', rawBody);
    const replay = authenticateIntegrationRequest({
      headers: {
        'x-integration-key': 'ik_x',
        'x-request-timestamp': timestamp,
        'x-request-id': 'req_3',
        'x-signature': signature,
      },
      rawBody,
      secret,
      keyActive: true,
      integrationActive: true,
      alreadySeenRequestId: true,
    });
    expect(replay.ok).toBe(false);
  });

  it('rejects revoked keys immediately', () => {
    const secret = generateIntegrationSecret();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = signIntegrationRequest(secret, timestamp, 'req_4', '{}');
    const result = authenticateIntegrationRequest({
      headers: {
        'x-integration-key': 'ik_x',
        'x-request-timestamp': timestamp,
        'x-request-id': 'req_4',
        'x-signature': signature,
      },
      rawBody: '{}',
      secret,
      keyActive: false,
      integrationActive: true,
    });
    expect(result.ok).toBe(false);
  });

  it('accepts a bearer secret with a fresh timestamp', () => {
    const secret = generateIntegrationSecret();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const result = authenticateIntegrationBearer({
      headers: {
        Authorization: `Bearer ${secret}`,
        'X-Request-Timestamp': timestamp,
        'X-Request-Id': 'req_v2',
      },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.token).toBe(secret);
      expect(result.requestId).toBe('req_v2');
    }
  });

  it('rejects a missing bearer scheme and a stale timestamp', () => {
    const secret = generateIntegrationSecret();
    const missing = parseBearerToken({ authorization: `Basic ${secret}` });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error).toBe('Missing authorization header.');

    const stale = authenticateIntegrationBearer({
      headers: {
        authorization: `Bearer ${secret}`,
        'x-request-timestamp': String(Math.floor(Date.now() / 1000) - 10_000),
      },
    });
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.error).toBe('Request timestamp outside allowed window.');
  });

  it('hashes secrets without revealing them', () => {
    const secret = generateIntegrationSecret();
    const hash = hashIntegrationSecret(secret);
    expect(hash).toHaveLength(64);
    expect(hash).not.toContain(secret);
  });
});
