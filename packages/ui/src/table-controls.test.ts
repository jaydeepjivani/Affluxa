import { describe, expect, it } from 'vitest';
import { buildTableHref } from './table-controls';

describe('buildTableHref', () => {
  it('omits empty params and applies overrides', () => {
    expect(
      buildTableHref('/leads', { q: 'acme', status: '', page: '1' }, { page: '2' }),
    ).toBe('/leads?q=acme&page=2');
  });

  it('returns the pathname when nothing remains', () => {
    expect(buildTableHref('/leads', { q: '  ' })).toBe('/leads');
  });
});
