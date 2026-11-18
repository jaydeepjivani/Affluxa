import type { FooterLink } from '@affluxa/shared';

export function formatFooterLinks(links: readonly FooterLink[]): string {
  return links.map((link) => `${link.label} ${link.href}`).join('\n');
}

/** One link per line: `Label https://example.com`. */
export function parseFooterLinks(
  raw: string,
): { ok: true; value: FooterLink[] } | { ok: false; error: string } {
  const links: FooterLink[] = [];
  const lines = raw.split('\n');
  for (const [index, line] of lines.entries()) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^(.*\S)\s+(https:\/\/\S+)$/);
    if (!match) {
      return {
        ok: false,
        error: `Footer link on line ${index + 1} must be "Label https://...".`,
      };
    }
    links.push({ label: match[1].trim(), href: match[2] });
  }
  return { ok: true, value: links };
}
