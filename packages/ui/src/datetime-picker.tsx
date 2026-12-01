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

export type DateTimeParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

/** Parse `YYYY-MM-DD`, `YYYY-MM-DDTHH:mm`, or ISO into calendar parts. */
export function parseDateTimeLocal(value: string | null | undefined): DateTimeParts | null {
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

export function formatDateTimeLocal(parts: DateTimeParts): string {
  return `${parts.year}-${pad(parts.month + 1)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

export function formatDateOnly(parts: Pick<DateTimeParts, 'year' | 'month' | 'day'>): string {
  return `${parts.year}-${pad(parts.month + 1)}-${pad(parts.day)}`;
}

function formatDisplay(parts: DateTimeParts, mode: 'datetime' | 'date'): string {
  const date = new Date(parts.year, parts.month, parts.day, parts.hour, parts.minute);
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(mode === 'datetime'
      ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' as const }
      : {}),
  }).format(date);
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function startWeekday(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

function isSameDay(parts: DateTimeParts | null, year: number, month: number, day: number): boolean {
  return Boolean(parts && parts.year === year && parts.month === month && parts.day === day);
}

export function DateTimePicker({
  label,
  name,
  defaultValue = '',
  value,
  onChange,
  description,
  error,
  required,
  id,
  className,
  triggerClassName,
  mode = 'datetime',
  bare = false,
  disabled,
  'aria-label': ariaLabel,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  description?: string;
  error?: string;
  required?: boolean;
  id?: string;
  className?: string;
  triggerClassName?: string;
  mode?: 'datetime' | 'date';
  /** Hide the field label when a parent already shows one. */
  bare?: boolean;
  disabled?: boolean;
  'aria-label'?: string;
}) {
  const autoId = useId();
  const fieldId = id ?? `${name}-${autoId}`;
  const panelId = `${fieldId}-panel`;
  const descId = error || description ? `${fieldId}-desc` : undefined;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const controlled = value !== undefined;
  const [inner, setInner] = useState(defaultValue);
  const current = controlled ? value : inner;

  const initial = parseDateTimeLocal(current || defaultValue);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initial?.year ?? new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(initial?.month ?? new Date().getMonth());
  const [hour, setHour] = useState(initial?.hour ?? 9);
  const [minute, setMinute] = useState(initial?.minute ?? 0);
  const [selectedDay, setSelectedDay] = useState<number | null>(initial?.day ?? null);
  const [placement, setPlacement] = useState<'below' | 'above'>('below');

  function publish(next: string) {
    if (!controlled) setInner(next);
    onChange?.(next);
  }

  useEffect(() => {
    if (!open) return;
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setPlacement(spaceBelow < 380 && rect.top > spaceBelow ? 'above' : 'below');
    }
    function onDoc(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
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
    for (let i = 0; i < offset; i += 1) list.push({ day: null, key: `e-${i}` });
    for (let day = 1; day <= total; day += 1) list.push({ day, key: `d-${day}` });
    return list;
  }, [viewYear, viewMonth]);

  const parts = parseDateTimeLocal(current);
  const display = parts ? formatDisplay(parts, mode) : mode === 'date' ? 'Select a date' : 'Select date & time';
  const today = new Date();

  function commit(day: number, nextHour = hour, nextMinute = minute) {
    setSelectedDay(day);
    setHour(nextHour);
    setMinute(nextMinute);
    const nextParts = { year: viewYear, month: viewMonth, day, hour: nextHour, minute: nextMinute };
    publish(mode === 'date' ? formatDateOnly(nextParts) : formatDateTimeLocal(nextParts));
  }

  function applyDate(date: Date, withTime: boolean) {
    setViewYear(date.getFullYear());
    setViewMonth(date.getMonth());
    const nextHour = withTime ? date.getHours() : hour;
    const nextMinute = withTime ? date.getMinutes() : minute;
    setHour(nextHour);
    setMinute(nextMinute);
    setSelectedDay(date.getDate());
    const nextParts = {
      year: date.getFullYear(),
      month: date.getMonth(),
      day: date.getDate(),
      hour: nextHour,
      minute: nextMinute,
    };
    publish(mode === 'date' ? formatDateOnly(nextParts) : formatDateTimeLocal(nextParts));
  }

  function clear() {
    publish('');
    setSelectedDay(null);
    setOpen(false);
  }

  function shiftMonth(delta: number) {
    const date = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(date.getFullYear());
    setViewMonth(date.getMonth());
  }

  function stepTime(part: 'hour' | 'minute', delta: number) {
    const nextHour = part === 'hour' ? (hour + delta + 24) % 24 : hour;
    const nextMinute = part === 'minute' ? (minute + delta + 60) % 60 : minute;
    setHour(nextHour);
    setMinute(nextMinute);
    if (selectedDay != null) commit(selectedDay, nextHour, nextMinute);
  }

  function openPanel() {
    if (disabled) return;
    const parsed = parseDateTimeLocal(current);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
      setHour(parsed.hour);
      setMinute(parsed.minute);
      setSelectedDay(parsed.day);
    }
    setOpen((prev) => !prev);
  }

  function onTriggerKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openPanel();
    }
  }

  const monthLabel = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(
    new Date(viewYear, viewMonth, 1),
  );
  const weekdayLabel =
    selectedDay != null
      ? new Intl.DateTimeFormat('en-GB', { weekday: 'long' }).format(new Date(viewYear, viewMonth, selectedDay))
      : 'Pick a day';

  return (
    <div
      ref={rootRef}
      className={cx('afx-field', 'afx-datetime', bare && 'is-compact', error && 'has-error', className)}
      data-afx-chrome=""
    >
      {bare ? null : (
        <span className="afx-field-label" id={`${fieldId}-label`}>
          {label}
          {required ? ' *' : ''}
        </span>
      )}
      <input type="hidden" name={name} value={current} required={required} />
      <button
        ref={triggerRef}
        type="button"
        id={fieldId}
        className={cx('afx-datetime-trigger', !current && 'is-empty', triggerClassName)}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-labelledby={bare ? undefined : `${fieldId}-label`}
        aria-label={ariaLabel ?? (bare ? label : undefined)}
        aria-describedby={descId}
        aria-invalid={error ? true : undefined}
        onClick={openPanel}
        onKeyDown={onTriggerKey}
      >
        <span className="afx-datetime-badge" aria-hidden="true">
          {parts ? pad(parts.day) : (
            <svg width="16" height="16" viewBox="0 0 18 18" fill="none">
              <rect x="2.5" y="3.5" width="13" height="12" rx="2.5" stroke="currentColor" strokeWidth="1.5" />
              <path d="M2.5 7.5h13M6 2.5v2M12 2.5v2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          )}
        </span>
        <span className="afx-datetime-copy">
          {bare ? null : <span className="afx-datetime-kicker">{mode === 'date' ? 'Date' : 'Date & time'}</span>}
          <span className="afx-datetime-value">{display}</span>
        </span>
        <span className="afx-datetime-chevron" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M4 6.5 8 10.5 12 6.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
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
          className={cx('afx-datetime-panel', placement === 'above' && 'is-above')}
        >
          <div className="afx-datetime-hero">
            <button type="button" className="afx-datetime-nav" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
              ‹
            </button>
            <div className="afx-datetime-hero-copy">
              <strong>{monthLabel}</strong>
              <span>{weekdayLabel}</span>
            </div>
            <button type="button" className="afx-datetime-nav" aria-label="Next month" onClick={() => shiftMonth(1)}>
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
                    isSameDay(parts, viewYear, viewMonth, cell.day) && 'is-selected',
                    today.getFullYear() === viewYear &&
                      today.getMonth() === viewMonth &&
                      today.getDate() === cell.day &&
                      'is-today',
                  )}
                  onClick={() => commit(cell.day!)}
                >
                  {cell.day}
                </button>
              ),
            )}
          </div>

          {mode === 'datetime' ? (
            <div className="afx-datetime-time">
              <TimeDial label="Hour" value={pad(hour)} onDown={() => stepTime('hour', -1)} onUp={() => stepTime('hour', 1)} />
              <span className="afx-datetime-colon" aria-hidden="true">
                :
              </span>
              <TimeDial label="Minute" value={pad(minute)} onDown={() => stepTime('minute', -1)} onUp={() => stepTime('minute', 1)} />
            </div>
          ) : null}

          <div className="afx-datetime-quick">
            <button type="button" onClick={() => applyDate(new Date(), mode === 'datetime')}>
              {mode === 'datetime' ? 'Now' : 'Today'}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = new Date();
                next.setDate(next.getDate() + 1);
                applyDate(next, false);
              }}
            >
              Tomorrow
            </button>
            {mode === 'datetime' ? (
              <button
                type="button"
                onClick={() => {
                  const next = new Date();
                  next.setHours(9, 0, 0, 0);
                  applyDate(next, true);
                }}
              >
                09:00
              </button>
            ) : null}
          </div>

          <div className="afx-datetime-actions">
            <Button type="button" variant="ghost" size="sm" onClick={clear}>
              Clear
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

function TimeDial({
  label,
  value,
  onUp,
  onDown,
}: {
  label: string;
  value: string;
  onUp: () => void;
  onDown: () => void;
}) {
  return (
    <div className="afx-datetime-dial">
      <span>{label}</span>
      <div>
        <button type="button" aria-label={`${label} up`} onClick={onUp}>
          +
        </button>
        <b>{value}</b>
        <button type="button" aria-label={`${label} down`} onClick={onDown}>
          −
        </button>
      </div>
    </div>
  );
}
