/** Client-safe filtering, sorting, and paging for embedded activity logs. */

export type ActivityLogEntry = {
  id: string;
  when: string;
  action: string;
  detail: string;
  /** ISO timestamp used for range filters and the When sort. */
  createdAt?: string;
  actorId?: string | null;
  actorLabel?: string | null;
  resourceType?: string;
  resourceId?: string | null;
  correlationId?: string | null;
  before?: string | null;
  after?: string | null;
  /** Field-level from/to captured for this action. */
  changes?: Array<{ field: string; from: string; to: string }>;
  /** Pretty-printed, already-redacted metadata. */
  metadata?: string;
};

export type ActivitySortKey = 'when' | 'action' | 'detail' | 'actor';
export type ActivitySortDir = 'asc' | 'desc';

export const ACTIVITY_PAGE_SIZES = [10, 25, 50, 100] as const;

export type ActivityFilter = {
  q: string;
  action: string;
  /** `YYYY-MM-DDTHH:mm` in `timeZone`. */
  from: string;
  to: string;
  timeZone: string;
};

const LOCAL_INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

export function activityTimestamp(entry: ActivityLogEntry): number | null {
  if (!entry.createdAt) return null;
  const ms = Date.parse(entry.createdAt);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Read a datetime-local value as wall time in `timeZone` and return UTC milliseconds.
 * `to` includes the rest of that minute.
 */
export function zonedInputToUtcMs(value: string, timeZone: string, bound: 'from' | 'to'): number | null {
  const match = LOCAL_INPUT.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute);
  let offset = 0;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(new Date(utcGuess));
    const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value ?? '0');
    const asUtc = Date.UTC(read('year'), read('month') - 1, read('day'), read('hour') % 24, read('minute'), read('second'));
    offset = asUtc - utcGuess;
  } catch {
    offset = 0;
  }
  return utcGuess - offset + (bound === 'to' ? 59_999 : 0);
}

export function filterActivityEntries(entries: ActivityLogEntry[], filter: ActivityFilter): ActivityLogEntry[] {
  const q = filter.q.trim().toLowerCase();
  const action = filter.action.trim();
  const fromMs = filter.from ? zonedInputToUtcMs(filter.from, filter.timeZone, 'from') : null;
  const toMs = filter.to ? zonedInputToUtcMs(filter.to, filter.timeZone, 'to') : null;

  return entries.filter((entry) => {
    if (action && entry.action !== action) return false;
    const at = activityTimestamp(entry);
    if (fromMs != null && (at == null || at < fromMs)) return false;
    if (toMs != null && (at == null || at > toMs)) return false;
    if (!q) return true;
    const haystack = [
      entry.action,
      entry.detail,
      entry.when,
      entry.actorLabel ?? '',
      entry.actorId ?? '',
      entry.resourceType ?? '',
      entry.resourceId ?? '',
      entry.metadata ?? '',
      entry.correlationId ?? '',
      ...(entry.changes ?? []).flatMap((change) => [change.field, change.from, change.to]),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function sortActivityEntries(entries: ActivityLogEntry[], key: ActivitySortKey, dir: ActivitySortDir): ActivityLogEntry[] {
  const sign = dir === 'asc' ? 1 : -1;
  const text = (entry: ActivityLogEntry) => {
    if (key === 'action') return entry.action;
    if (key === 'detail') return entry.detail;
    if (key === 'actor') return entry.actorLabel ?? entry.actorId ?? '';
    return entry.when;
  };
  return [...entries].sort((a, b) => {
    if (key === 'when') {
      const left = activityTimestamp(a);
      const right = activityTimestamp(b);
      if (left != null && right != null && left !== right) return (left - right) * sign;
      if (left != null && right == null) return -1;
      if (left == null && right != null) return 1;
    }
    return text(a).localeCompare(text(b), 'en') * sign;
  });
}

export function paginateActivity(entries: ActivityLogEntry[], page: number, pageSize: number): {
  items: ActivityLogEntry[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
} {
  const size = Math.min(100, Math.max(1, Math.floor(pageSize) || 10));
  const total = entries.length;
  const totalPages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, page), totalPages);
  const start = (current - 1) * size;
  return { items: entries.slice(start, start + size), page: current, pageSize: size, total, totalPages };
}

export function activityActor(entry: ActivityLogEntry): string {
  return entry.actorLabel || (entry.actorId ? `${entry.actorId.slice(0, 8)}…` : 'System');
}

export function activityResource(entry: ActivityLogEntry): string | null {
  if (!entry.resourceType && !entry.resourceId) return null;
  return `${entry.resourceType ?? 'resource'}${entry.resourceId ? ` / ${entry.resourceId}` : ''}`;
}
