type Entry = { at: number; value: unknown };

const buckets = new Map<string, Entry>();

export function readRefCache<T>(key: string, ttlMs: number): T | undefined {
  const hit = buckets.get(key);
  if (!hit || hit.at + ttlMs <= Date.now()) return undefined;
  return hit.value as T;
}

export function writeRefCache<T>(key: string, value: T): void {
  buckets.set(key, { at: Date.now(), value });
}

/** Drop cached affiliate and campaign names after a create or rename. */
export function clearRefCache(): void {
  buckets.clear();
}
