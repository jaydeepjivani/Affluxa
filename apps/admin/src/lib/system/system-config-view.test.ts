import { describe, expect, it } from 'vitest';
import { DEFAULT_SYSTEM_SETTINGS } from '@affluxa/shared';
import { parseFooterLinks } from './footer-links';
import {
  contrastLabel,
  contrastRatio,
  diffDrafts,
  formatDateExample,
  hasDraftErrors,
  newFooterRow,
  serializeFooterRows,
  toDraft,
  validateDraft,
} from './system-config-view';

const base = toDraft({
  ...DEFAULT_SYSTEM_SETTINGS,
  footer_links: [{ label: 'Privacy', href: 'https://example.com/privacy' }],
});

describe('system config view helpers', () => {
  it('serializes footer rows in the format the server action parses', () => {
    const rows = [
      newFooterRow('Privacy policy', 'https://example.com/privacy'),
      newFooterRow('', ''),
      newFooterRow(' Terms ', ' https://example.com/terms '),
    ];
    const text = serializeFooterRows(rows);
    expect(text).toBe('Privacy policy https://example.com/privacy\nTerms https://example.com/terms');
    expect(parseFooterLinks(text)).toEqual({
      ok: true,
      value: [
        { label: 'Privacy policy', href: 'https://example.com/privacy' },
        { label: 'Terms', href: 'https://example.com/terms' },
      ],
    });
  });

  it('diffs only fields whose normalised value changed', () => {
    expect(diffDrafts(base, { ...base, system_name: ' AFFLUXA ', currency: 'usd' })).toEqual([]);
    const changes = diffDrafts(base, {
      ...base,
      tagline: 'New tagline',
      maintenance_mode: true,
      footer_links: [],
    });
    expect(changes.map((change) => change.key)).toEqual(['tagline', 'footer_links', 'maintenance_mode']);
    expect(changes.find((change) => change.key === 'maintenance_mode')).toMatchObject({ before: 'off', after: 'on' });
    expect(changes.find((change) => change.key === 'footer_links')).toMatchObject({ before: 'Privacy', after: '—' });
  });

  it('mirrors server validation for required name, currency and https footer links', () => {
    expect(hasDraftErrors(validateDraft(base))).toBe(false);
    const row = newFooterRow('Help', 'http://example.com');
    const errors = validateDraft({ ...base, system_name: ' ', currency: 'EU', footer_links: [row] });
    expect(errors.system_name).toBeDefined();
    expect(errors.currency).toBeDefined();
    expect(errors.footerRows?.[row.id]).toBe('Use an https:// URL.');
    expect(hasDraftErrors(errors)).toBe(true);
    // An empty currency falls back to the server default, so it is allowed.
    expect(validateDraft({ ...base, currency: '' }).currency).toBeUndefined();
  });

  it('computes WCAG contrast and labels it', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
    expect(contrastRatio('#zzz', '#FFFFFF')).toBeNull();
    expect(contrastLabel(5).tone).toBe('ok');
    expect(contrastLabel(3.2).tone).toBe('warn');
    expect(contrastLabel(1.5).tone).toBe('bad');
  });

  it('formats date examples', () => {
    expect(formatDateExample('DD-MM-YYYY', new Date(2026, 10, 18))).toBe('18-11-2026');
  });

  it('never blocks values the server accepts', () => {
    expect(hasDraftErrors(validateDraft({ ...base, support_email: 'ops@localhost' }))).toBe(false);
    // A freshly added, untouched row is ignored rather than blocking the save.
    expect(hasDraftErrors(validateDraft({ ...base, footer_links: [...base.footer_links, newFooterRow()] }))).toBe(false);
    expect(diffDrafts(base, { ...base, footer_links: [...base.footer_links, newFooterRow()] })).toEqual([]);
  });
});
