import type { ReactNode } from 'react';
import { Button, cx } from './primitives';
import { SearchSelect } from './search-select';

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export type TableQueryParams = Record<string, string | undefined | null>;

/** Build a relative query URL, dropping empty values and resetting page when requested. */
export function buildTableHref(
  pathname: string,
  params: TableQueryParams,
  overrides: TableQueryParams = {},
): string {
  const merged: Record<string, string> = {};
  for (const [key, value] of Object.entries({ ...params, ...overrides })) {
    if (value == null) continue;
    const trimmed = String(value).trim();
    if (!trimmed) continue;
    merged[key] = trimmed;
  }
  const qs = new URLSearchParams(merged).toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

export type TableFilterField = {
  name: string;
  label: string;
  defaultValue?: string;
  placeholder?: string;
  type?: 'text' | 'search' | 'select';
  options?: readonly { value: string; label: string }[];
  /** Optional width hint for text inputs. */
  width?: string;
};

/**
 * Search + filters + page-length controls for DataTable pages.
 * Uses a GET form so list pages stay server-rendered.
 */
export function TableToolbar({
  searchPlaceholder = 'Search…',
  searchName = 'q',
  searchDefault = '',
  filters = [],
  pageSize = 25,
  pageSizeName = 'pageSize',
  children,
  className,
  submitLabel = 'Apply',
}: {
  searchPlaceholder?: string;
  searchName?: string;
  searchDefault?: string;
  filters?: readonly TableFilterField[];
  pageSize?: number;
  pageSizeName?: string;
  children?: ReactNode;
  className?: string;
  submitLabel?: string;
}) {
  return (
    <form method="get" role="search" className={cx('afx-table-toolbar', className)}>
      <label className="afx-table-toolbar-field">
        <span className="afx-table-toolbar-label">Search</span>
        <input
          className="afx-input"
          type="search"
          name={searchName}
          defaultValue={searchDefault}
          placeholder={searchPlaceholder}
          aria-label="Search"
        />
      </label>
      {filters.map((filter) =>
        filter.type === 'select' ? (
          <label key={filter.name} className="afx-table-toolbar-field">
            <span className="afx-table-toolbar-label">{filter.label}</span>
            <SearchSelect
              className="afx-input"
              name={filter.name}
              defaultValue={filter.defaultValue ?? ''}
              aria-label={filter.label}
            >
              {(filter.options ?? []).map((option) => (
                <option key={option.value || '__all'} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SearchSelect>
          </label>
        ) : (
          <label key={filter.name} className="afx-table-toolbar-field">
            <span className="afx-table-toolbar-label">{filter.label}</span>
            <input
              className="afx-input"
              type={filter.type ?? 'text'}
              name={filter.name}
              defaultValue={filter.defaultValue ?? ''}
              placeholder={filter.placeholder}
              aria-label={filter.label}
              style={filter.width ? { minWidth: filter.width } : undefined}
            />
          </label>
        ),
      )}
      <label className="afx-table-toolbar-field afx-table-toolbar-field--narrow">
        <span className="afx-table-toolbar-label">Rows</span>
        <SearchSelect
          className="afx-input"
          name={pageSizeName}
          defaultValue={String(pageSize)}
          aria-label="Rows per page"
        >
          {PAGE_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </SearchSelect>
      </label>
      {children}
      <div className="afx-table-toolbar-actions">
        <Button type="submit" variant="secondary" size="sm">
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function PaginationBar({
  page,
  totalPages,
  total,
  pageSize,
  hrefForPage,
  className,
}: {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  hrefForPage: (page: number) => string;
  className?: string;
}) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <nav
      aria-label="Pagination"
      className={cx('afx-pagination', className)}
    >
      <span className="afx-pagination-meta">
        {total === 0
          ? 'No rows'
          : `Showing ${from}–${to} of ${total} · page ${page}/${totalPages}`}
      </span>
      <div className="afx-pagination-links">
        {page > 1 ? (
          <a className="afx-pagination-link" href={hrefForPage(page - 1)}>
            Previous
          </a>
        ) : (
          <span className="afx-pagination-link is-disabled">Previous</span>
        )}
        {page < totalPages ? (
          <a className="afx-pagination-link" href={hrefForPage(page + 1)}>
            Next
          </a>
        ) : (
          <span className="afx-pagination-link is-disabled">Next</span>
        )}
      </div>
    </nav>
  );
}
