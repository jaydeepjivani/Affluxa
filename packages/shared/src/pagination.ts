export type PageParams = {
  page: number;
  pageSize: number;
};

export type PageResult<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export function parsePageParams(
  input: { page?: string | number | null; pageSize?: string | number | null },
  defaults: PageParams = { page: 1, pageSize: 25 },
): PageParams {
  const page = Math.max(1, Number(input.page ?? defaults.page) || 1);
  const pageSizeRaw = Number(input.pageSize ?? defaults.pageSize) || defaults.pageSize;
  const pageSize = Math.min(100, Math.max(1, pageSizeRaw));
  return { page, pageSize };
}

export function paginateArray<T>(items: T[], params: PageParams): PageResult<T> {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / params.pageSize));
  const page = Math.min(params.page, totalPages);
  const start = (page - 1) * params.pageSize;
  return {
    items: items.slice(start, start + params.pageSize),
    page,
    pageSize: params.pageSize,
    total,
    totalPages,
  };
}

export function rangeOffset(params: PageParams): { from: number; to: number } {
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;
  return { from, to };
}
