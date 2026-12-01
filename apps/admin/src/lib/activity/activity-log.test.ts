import { describe, expect, it } from 'vitest';
import {
  filterActivityEntries,
  paginateActivity,
  sortActivityEntries,
  zonedInputToUtcMs,
  type ActivityLogEntry,
} from './activity-log';

const zone = 'Asia/Calcutta';

function entry(partial: Partial<ActivityLogEntry> & Pick<ActivityLogEntry, 'id' | 'action'>): ActivityLogEntry {
  return {
    when: partial.when ?? partial.action,
    detail: partial.detail ?? '—',
    ...partial,
  };
}

describe('activity log table helpers', () => {
  it('reads a from/to picker value as IST wall time', () => {
    expect(new Date(zonedInputToUtcMs('2026-11-01T10:00', zone, 'from')!).toISOString()).toBe('2026-11-01T04:30:00.000Z');
    expect(zonedInputToUtcMs('2026-11-01T10:00', zone, 'to')).toBe(Date.parse('2026-11-01T04:30:00.000Z') + 59_999);
    expect(zonedInputToUtcMs('nope', zone, 'from')).toBeNull();
  });

  it('filters by search, action, and the datetime range', () => {
    const rows = [
      entry({ id: '1', action: 'affiliate.update', detail: 'status: active', createdAt: '2026-11-01T04:30:00.000Z', actorLabel: 'Ada' }),
      entry({ id: '2', action: 'affiliate.status', detail: 'status: suspended', createdAt: '2026-11-02T04:30:00.000Z', actorLabel: 'Grace' }),
      entry({ id: '3', action: 'affiliate.update', detail: 'keys: name', createdAt: '2026-12-01T04:30:00.000Z' }),
    ];
    expect(filterActivityEntries(rows, { q: 'grace', action: '', from: '', to: '', timeZone: zone }).map((row) => row.id)).toEqual(['2']);
    expect(filterActivityEntries(rows, { q: '', action: 'affiliate.update', from: '', to: '', timeZone: zone }).map((row) => row.id)).toEqual(['1', '3']);
    expect(
      filterActivityEntries(rows, { q: '', action: '', from: '2026-11-01T10:00', to: '2026-11-02T10:00', timeZone: zone }).map((row) => row.id),
    ).toEqual(['1', '2']);
  });

  it('sorts by column and pages the result', () => {
    const rows = [
      entry({ id: 'b', action: 'beta', detail: 'b', createdAt: '2026-11-02T00:00:00.000Z', actorLabel: 'Zoe' }),
      entry({ id: 'a', action: 'alpha', detail: 'a', createdAt: '2026-11-03T00:00:00.000Z', actorLabel: 'Ada' }),
      entry({ id: 'c', action: 'gamma', detail: 'c', createdAt: '2026-11-01T00:00:00.000Z', actorLabel: 'Grace' }),
    ];
    expect(sortActivityEntries(rows, 'when', 'desc').map((row) => row.id)).toEqual(['a', 'b', 'c']);
    expect(sortActivityEntries(rows, 'action', 'asc').map((row) => row.id)).toEqual(['a', 'b', 'c']);
    expect(sortActivityEntries(rows, 'actor', 'asc').map((row) => row.id)).toEqual(['a', 'c', 'b']);
    const page = paginateActivity(rows, 2, 2);
    expect(page).toMatchObject({ page: 2, pageSize: 2, total: 3, totalPages: 2 });
    expect(page.items.map((row) => row.id)).toEqual(['c']);
    expect(paginateActivity(rows, 9, 10).page).toBe(1);
  });
});
