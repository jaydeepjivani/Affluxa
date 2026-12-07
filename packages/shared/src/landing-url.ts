/** Drop query parameters. Keep a `/#/` path when the link uses one. */
export function stripLandingUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const hashAt = trimmed.indexOf('#');
  const beforeHash = hashAt === -1 ? trimmed : trimmed.slice(0, hashAt);
  const hash = hashAt === -1 ? '' : trimmed.slice(hashAt);
  const base = stripQueryPart(beforeHash);
  if (!hash.startsWith('#/')) return base;
  return `${base}${stripQueryPart(hash)}`;
}

function stripQueryPart(value: string): string {
  const cut = value.split('?')[0] ?? value;
  if (/^https?:\/\//i.test(cut)) {
    try {
      const url = new URL(cut);
      return `${url.origin}${url.pathname}`;
    } catch {
      return cut;
    }
  }
  return cut;
}
