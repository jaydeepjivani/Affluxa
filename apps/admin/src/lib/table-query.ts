import {
  parsePageParams,
  paginateArray,
  type PageResult,
} from '@affluxa/shared';
import { buildTableHref, type TableQueryParams } from '@affluxa/ui';

export function paginateRows<T>(
  rows: readonly T[],
  params: { page?: string; pageSize?: string },
): PageResult<T> {
  return paginateArray([...rows], parsePageParams(params));
}

export function tableHrefFactory(
  pathname: string,
  params: TableQueryParams,
): (page: number) => string {
  return (page: number) =>
    buildTableHref(pathname, params, { page: String(page) });
}

/** Case-insensitive haystack match across stringifiable fields. */
export function matchesQuery(
  row: Record<string, unknown>,
  q: string | undefined,
  keys: readonly string[],
): boolean {
  const needle = (q ?? '').trim().toLowerCase();
  if (!needle) return true;
  return keys.some((key) => {
    const value = row[key];
    if (value == null) return false;
    if (Array.isArray(value)) {
      return value.join(' ').toLowerCase().includes(needle);
    }
    return String(value).toLowerCase().includes(needle);
  });
}
