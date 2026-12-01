'use client';

import { useMemo, useState, type ReactNode } from 'react';
import {
  DataTable,
  type DataTableHeader,
  PAGE_SIZE_OPTIONS,
  SearchSelect,
} from '@affluxa/ui';

export type ClientTableRow = {
  id: string;
  searchText: string;
  cells: ReactNode[];
};

/**
 * Client-side search + page-length + pagination for embedded tables
 * (settings screens, detail pages) that are not URL-driven lists.
 */
export function ClientDataTable({
  caption,
  headers,
  rows,
  description,
  actions,
  initialPageSize = 10,
}: {
  caption: string;
  headers: DataTableHeader[];
  rows: ClientTableRow[];
  description?: ReactNode;
  actions?: ReactNode;
  initialPageSize?: number;
}) {
  const [q, setQ] = useState('');
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) => row.searchText.toLowerCase().includes(needle));
  }, [q, rows]);

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize) || 1);
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);
  const from = total === 0 ? 0 : start + 1;
  const to = Math.min(start + pageSize, total);

  return (
    <div className="afx-client-table">
      <div className="afx-table-toolbar" style={{ marginBottom: '0.75rem' }}>
        <label className="afx-table-toolbar-field">
          <span className="afx-table-toolbar-label">Search</span>
          <input
            className="afx-input"
            type="search"
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              setPage(1);
            }}
            placeholder="Filter rows…"
            aria-label={`Search ${caption}`}
          />
        </label>
        <label className="afx-table-toolbar-field afx-table-toolbar-field--narrow">
          <span className="afx-table-toolbar-label">Rows</span>
          <SearchSelect
            className="afx-input"
            value={pageSize}
            aria-label="Rows per page"
            onChange={(event) => {
              setPageSize(Number(event.target.value));
              setPage(1);
            }}
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </SearchSelect>
        </label>
      </div>
      <DataTable
        caption={caption}
        headers={headers}
        description={description}
        actions={actions}
      >
        {items.length === 0 ? (
          <tr>
            <td colSpan={headers.length}>No matching rows.</td>
          </tr>
        ) : (
          items.map((row) => (
            <tr key={row.id}>
              {row.cells.map((cell, index) => (
                <td key={`${row.id}-${index}`}>{cell}</td>
              ))}
            </tr>
          ))
        )}
      </DataTable>
      <nav aria-label="Pagination" className="afx-pagination">
        <span className="afx-pagination-meta">
          {total === 0
            ? 'No rows'
            : `Showing ${from}–${to} of ${total} · page ${safePage}/${totalPages}`}
        </span>
        <div className="afx-pagination-links">
          <button
            type="button"
            className="afx-pagination-link"
            disabled={safePage <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Previous
          </button>
          <button
            type="button"
            className="afx-pagination-link"
            disabled={safePage >= totalPages}
            onClick={() =>
              setPage((current) => Math.min(totalPages, current + 1))
            }
          >
            Next
          </button>
        </div>
      </nav>
    </div>
  );
}
