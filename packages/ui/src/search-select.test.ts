import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { optionMatchesQuery, readSelectOptions } from './search-select';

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

  it('matches a destination by its rotator group', () => {
    const option = { label: 'Offer A (222222222)', value: 'dest-1', group: 'Roof rotator (111111111)' };
    expect(optionMatchesQuery(option, 'roof')).toBe(true);
    expect(optionMatchesQuery(option, 'offer a')).toBe(true);
    expect(optionMatchesQuery(option, 'missing')).toBe(false);
  });
});
