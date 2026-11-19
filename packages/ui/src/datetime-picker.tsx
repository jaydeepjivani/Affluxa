'use client';

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { Button, cx } from './primitives';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Parse `YYYY-MM-DDTHH:mm` or ISO into local calendar parts. */
export function parseDateTimeLocal(value: string | null | undefined): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} | null {
  if (!value) return null;
  const match = value
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (match) {
    return {
      year: Number(match[1]),
      month: Number(match[2]) - 1,
      day: Number(match[3]),
      hour: Number(match[4] ?? 0),
      minute: Number(match[5] ?? 0),
    };
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    year: date.getFullYear(),
    month: date.getMonth(),
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
  };
}

export function formatDateTimeLocal(parts: {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}): string {
  return `${parts.year}-${pad(parts.month + 1)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

function formatDisplay(parts: {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}): string {
  const date = new Date(parts.year, parts.month, parts.day, parts.hour, parts.minute);
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function startWeekday(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

export function DateTimePicker({
  label,
  name,
  defaultValue = '',
  description,
  error,
  required,
  id,
  className,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  description?: string;
  error?: string;
  required?: boolean;
  id?: string;
  className?: string;
}) {
  const autoId = useId();
  const fieldId = id ?? `${name}-${autoId}`;
  const panelId = `${fieldId}-panel`;
  const descId = error || description ? `${fieldId}-desc` : undefined;
  const rootRef = useRef<HTMLDivElement>(null);

  const initial = parseDateTimeLocal(defaultValue);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(defaultValue);
  const [viewYear, setViewYear] = useState(
    initial?.year ?? new Date().getFullYear(),
  );
  const [viewMonth, setViewMonth] = useState(
    initial?.month ?? new Date().getMonth(),
  );
  const [hour, setHour] = useState(initial?.hour ?? 9);
  const [minute, setMinute] = useState(initial?.minute ?? 0);
  const [selectedDay, setSelectedDay] = useState<number | null>(
    initial?.day ?? null,
  );

  useEffect(() => {
    if (!open) return;
    function onDoc(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const cells = useMemo(() => {
    const total = daysInMonth(viewYear, viewMonth);
    const offset = startWeekday(viewYear, viewMonth);
    const list: Array<{ day: number | null; key: string }> = [];
    for (let i = 0; i < offset; i += 1) {
      list.push({ day: null, key: `e-${i}` });
    }
    for (let day = 1; day <= total; day += 1) {
      list.push({ day, key: `d-${day}` });
    }
    return list;
  }, [viewYear, viewMonth]);

  const display = useMemo(() => {
    const parts = parseDateTimeLocal(value);
    return parts ? formatDisplay(parts) : 'Select date & time';
  }, [value]);

  function commit(day: number, nextHour = hour, nextMinute = minute) {
    const next = formatDateTimeLocal({
      year: viewYear,
      month: viewMonth,
      day,
      hour: nextHour,
      minute: nextMinute,
    });
    setSelectedDay(day);
    setHour(nextHour);
    setMinute(nextMinute);
    setValue(next);
  }

  function clear() {
    setValue('');
    setSelectedDay(null);
    setOpen(false);
  }

  function shiftMonth(delta: number) {
    const date = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(date.getFullYear());
    setViewMonth(date.getMonth());
  }

  function onTriggerKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setOpen(true);
    }
  }

  return (
    <div
      ref={rootRef}
      className={cx('afx-field', 'afx-datetime', error && 'has-error', className)}
    >
      <span className="afx-field-label" id={`${fieldId}-label`}>
        {label}
        {required ? ' *' : ''}
      </span>
      <input type="hidden" name={name} value={value} required={required} />
      <button
        type="button"
        id={fieldId}
        className={cx('afx-datetime-trigger', !value && 'is-empty')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-labelledby={`${fieldId}-label`}
        aria-describedby={descId}
        aria-invalid={error ? true : undefined}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={onTriggerKey}
      >
        <span className="afx-datetime-value">{display}</span>
        <span className="afx-datetime-icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <rect
              x="2.5"
              y="3.5"
              width="13"
              height="12"
              rx="2.5"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <path d="M2.5 7.5h13" stroke="currentColor" strokeWidth="1.5" />
            <path
              d="M6 2.5v2M12 2.5v2"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </span>
      </button>
      {error || description ? (
        <span id={descId} className="afx-field-desc">
          {error ?? description}
        </span>
      ) : null}

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label={`${label} calendar`}
          className="afx-datetime-panel"
        >
          <div className="afx-datetime-month">
            <button
              type="button"
              className="afx-datetime-nav"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
            >
              ‹
            </button>
            <strong>
              {new Intl.DateTimeFormat('en-IN', {
                month: 'long',
                year: 'numeric',
              }).format(new Date(viewYear, viewMonth, 1))}
            </strong>
            <button
              type="button"
              className="afx-datetime-nav"
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
            >
              ›
            </button>
          </div>

          <div className="afx-datetime-weekdays" aria-hidden="true">
            {WEEKDAYS.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="afx-datetime-grid" role="grid">
            {cells.map((cell) =>
              cell.day == null ? (
                <span key={cell.key} className="afx-datetime-day is-empty" />
              ) : (
                <button
                  key={cell.key}
                  type="button"
                  role="gridcell"
                  className={cx(
                    'afx-datetime-day',
                    selectedDay === cell.day &&
                      parseDateTimeLocal(value)?.month === viewMonth &&
                      parseDateTimeLocal(value)?.year === viewYear &&
                      'is-selected',
                  )}
                  onClick={() => commit(cell.day!)}
                >
                  {cell.day}
                </button>
              ),
            )}
          </div>

          <div className="afx-datetime-time">
            <label>
              <span>Hour</span>
              <select
                className="afx-input"
                value={hour}
                aria-label="Hour"
                onChange={(event) => {
                  const nextHour = Number(event.target.value);
                  setHour(nextHour);
                  if (selectedDay != null) commit(selectedDay, nextHour, minute);
                }}
              >
                {Array.from({ length: 24 }, (_, i) => (
                  <option key={i} value={i}>
                    {pad(i)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Minute</span>
              <select
                className="afx-input"
                value={minute}
                aria-label="Minute"
                onChange={(event) => {
                  const nextMinute = Number(event.target.value);
                  setMinute(nextMinute);
                  if (selectedDay != null) commit(selectedDay, hour, nextMinute);
                }}
              >
                {Array.from({ length: 12 }, (_, i) => i * 5).map((m) => (
                  <option key={m} value={m}>
                    {pad(m)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="afx-datetime-actions">
            <Button type="button" variant="ghost" size="sm" onClick={clear}>
              Clear
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                const now = new Date();
                setViewYear(now.getFullYear());
                setViewMonth(now.getMonth());
                commit(now.getDate(), now.getHours(), Math.floor(now.getMinutes() / 5) * 5);
              }}
            >
              Now
            </Button>
            <Button type="button" size="sm" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
