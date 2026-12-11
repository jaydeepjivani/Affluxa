import { createHmac, timingSafeEqual } from 'node:crypto';

export type LinkTestGrant = { origin: string; exp: number };

function signingKey(key?: string): string {
  return (
    key ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.AFFLUXA_CREDENTIAL_ENCRYPTION_KEY ||
    'affluxa-link-test-dev'
  );
}

/** Short-lived proof that an admin opened the test. The public route will not arm without it. */
export function issueLinkTestToken(origin: string, now = Date.now(), key?: string): string {
  const payload = Buffer.from(JSON.stringify({ origin, exp: now + 10 * 60 * 1000 })).toString('base64url');
  const sig = createHmac('sha256', signingKey(key)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function readLinkTestToken(token: string, now = Date.now(), key?: string): LinkTestGrant | null {
  const splitAt = token.lastIndexOf('.');
  if (splitAt <= 0) return null;
  const payload = token.slice(0, splitAt);
  const sig = token.slice(splitAt + 1);
  const expected = createHmac('sha256', signingKey(key)).update(payload).digest('base64url');
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const body = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Partial<LinkTestGrant>;
    if (typeof body.origin !== 'string' || !body.origin.startsWith('http')) return null;
    if (typeof body.exp !== 'number' || body.exp <= now) return null;
    return { origin: body.origin, exp: body.exp };
  } catch {
    return null;
  }
}
