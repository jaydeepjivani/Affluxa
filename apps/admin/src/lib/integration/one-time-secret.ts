type OneTimeSecret = {
  secret: string;
  keyId: string;
  expiresAt: number;
};

declare global {
  // eslint-disable-next-line no-var
  var __affluxaOneTimeSecrets: Map<string, OneTimeSecret> | undefined;
}

function registry(): Map<string, OneTimeSecret> {
  if (!globalThis.__affluxaOneTimeSecrets) {
    globalThis.__affluxaOneTimeSecrets = new Map();
  }
  return globalThis.__affluxaOneTimeSecrets;
}

/** Store a newly issued secret server-side; return an opaque token for redirect. */
export function stashOneTimeSecret(secret: string, keyId: string): string {
  const token = `ots_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  registry().set(token, {
    secret,
    keyId,
    expiresAt: Date.now() + 5 * 60_000,
  });
  return token;
}

/** Consume a one-time secret token (single read). Never puts secret in URLs. */
export function consumeOneTimeSecret(
  token: string | undefined,
): { secret: string; keyId: string } | null {
  if (!token) return null;
  const entry = registry().get(token);
  registry().delete(token);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) return null;
  return { secret: entry.secret, keyId: entry.keyId };
}
