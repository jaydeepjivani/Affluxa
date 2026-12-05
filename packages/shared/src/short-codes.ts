/** 9-digit public codes shared by affiliates, campaigns, rotators, destinations, and landing pages. */

const SHORT_CODE_RE = /^[1-9][0-9]{8}$/;

const issued = new Set<string>();

export function isShortCode(value: string | null | undefined): boolean {
  return SHORT_CODE_RE.test(String(value ?? '').trim());
}

/**
 * Value to put in a tracking URL. A valid short code wins; otherwise the
 * internal id is used so links still work before a code exists.
 */
export function publicTrackingRef(id: string, shortCode?: string | null): string {
  const code = String(shortCode ?? '').trim();
  if (isShortCode(code)) return code;
  return String(id ?? '');
}

function randomNineDigits(): string {
  const buf = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buf);
    return String(100_000_000 + (buf[0] % 900_000_000));
  }
  return String(100_000_000 + Math.floor(Math.random() * 900_000_000));
}

/**
 * Mint a 9-digit code for an in-memory row. The database trigger is the source
 * of truth when the row is inserted: it keeps this code when it is free, and
 * replaces it when it is not.
 */
export function mintShortCode(avoid?: Iterable<string | null | undefined>): string {
  const blocked = new Set<string>();
  if (avoid) {
    for (const value of avoid) {
      const code = String(value ?? '').trim();
      if (code) blocked.add(code);
    }
  }
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const code = randomNineDigits();
    if (blocked.has(code) || issued.has(code)) continue;
    issued.add(code);
    return code;
  }
  throw new Error('short_code allocation failed');
}
