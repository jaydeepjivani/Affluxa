import { describe, expect, it } from 'vitest';
import { formatFooterLinks, parseFooterLinks } from './footer-links';

describe('footer links', () => {
  it('parses label and https URL lines', () => {
    const parsed = parseFooterLinks('Help center https://example.com/help\n\nStatus https://status.example.com');
    expect(parsed).toEqual({
      ok: true,
      value: [
        { label: 'Help center', href: 'https://example.com/help' },
        { label: 'Status', href: 'https://status.example.com' },
      ],
    });
  });

  it('rejects links that are not https', () => {
    const parsed = parseFooterLinks('Help http://example.com');
    expect(parsed.ok).toBe(false);
  });

  it('round-trips formatted links', () => {
    const links = [{ label: 'Docs', href: 'https://docs.example.com' }];
    const parsed = parseFooterLinks(formatFooterLinks(links));
    expect(parsed).toEqual({ ok: true, value: links });
  });
});
