import { describe, expect, it } from 'vitest';
import { paginateArray, parsePageParams, rangeOffset } from './pagination';

describe('pagination helpers', () => {
  it('parses and clamps page params', () => {
    expect(parsePageParams({ page: '0', pageSize: '500' })).toEqual({
      page: 1,
      pageSize: 100,
    });
  });

  it('slices arrays and computes offsets', () => {
    const result = paginateArray([1, 2, 3, 4, 5], { page: 2, pageSize: 2 });
    expect(result.items).toEqual([3, 4]);
    expect(result.totalPages).toBe(3);
    expect(rangeOffset({ page: 2, pageSize: 25 })).toEqual({ from: 25, to: 49 });
  });
});
