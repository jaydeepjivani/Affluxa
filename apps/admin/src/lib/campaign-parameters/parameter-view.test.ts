import { describe, expect, it } from 'vitest';
import { buildPreview } from './parameter-view';

const m = (source_key: string, destination_param: string, extra: Partial<Parameters<typeof buildPreview>[2][number]> = {}) => ({
  source_key,
  destination_param,
  macro_template: null,
  landing_page_id: null,
  is_required: false,
  sort_order: 0,
  ...extra,
});

describe('parameter URL preview', () => {
  it('applies global + page-scoped mappings in sort order and expands macros', () => {
    const preview = buildPreview('https://lp.example/a', 'lp1', [
      m('sub1', 's1', { sort_order: 2 }),
      m('click_id', 'cid', { sort_order: 1, macro_template: 'x-{click_id}' }),
      m('source', 'src', { landing_page_id: 'other' }),
    ]);
    expect(preview.parts).toEqual([
      { key: 'cid', value: 'x-c_8f2a91' },
      { key: 's1', value: 'fb' },
    ]);
    expect(preview.warnings).toEqual([]);
  });

  it('warns about missing click_id, duplicates and empty required params', () => {
    const preview = buildPreview('https://lp.example/', null, [m('sub3', 'a', { is_required: true }), m('sub1', 'a')]);
    expect(preview.warnings).toEqual([
      'No mapping uses click_id — postbacks need it to attribute conversions.',
      'Destination param "a" is set more than once.',
      'Required "a" would be empty for this sample click.',
    ]);
  });
});
