import { describe, expect, it } from 'vitest';
import {
  formatDateOnly,
  formatDateTimeLocal,
  parseDateTimeLocal,
} from './datetime-picker';

describe('DateTimePicker helpers', () => {
  it('parses and formats local datetime values', () => {
    const parsed = parseDateTimeLocal('2026-11-19T14:30');
    expect(parsed).toEqual({
      year: 2026,
      month: 10,
      day: 19,
      hour: 14,
      minute: 30,
    });
    expect(formatDateTimeLocal(parsed!)).toBe('2026-11-19T14:30');
  });

  it('returns null for empty or invalid values', () => {
    expect(parseDateTimeLocal('')).toBeNull();
    expect(parseDateTimeLocal('not-a-date')).toBeNull();
  });

  it('formats a date-only value for date fields', () => {
    expect(formatDateOnly({ year: 2026, month: 11, day: 1 })).toBe('2026-12-01');
    expect(parseDateTimeLocal('2026-12-01')).toMatchObject({ year: 2026, month: 11, day: 1, hour: 0, minute: 0 });
  });
});
