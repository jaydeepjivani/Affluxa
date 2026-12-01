import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { readSelectOptions } from './search-select';

describe('readSelectOptions', () => {
  it('reads options, groups, and disabled entries', () => {
    const options = readSelectOptions(
      createElement(
        'optgroup',
        { label: 'Campaigns' },
        createElement('option', { value: '1', disabled: true }, 'One'),
        createElement('option', { value: '' }, 'All'),
      ),
    );
    expect(options).toEqual([
      { value: '1', label: 'One', disabled: true, group: 'Campaigns', selected: false },
      { value: '', label: 'All', disabled: false, group: 'Campaigns', selected: false },
    ]);
  });
});
