/** Display formatting shared by redesigned admin pages. Pure functions only. */

const LOCALE = 'en';

export function formatCount(value: number): string {
  return new Intl.NumberFormat(LOCALE).format(value);
}

/** Money always shows its currency. Falls back to "1,234.00 XYZ" for unknown codes. */
export function formatMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat(LOCALE, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

/** A 0–1 ratio as a percentage; null renders as an em dash. */
export function formatRate(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return `${(value * 100).toFixed(1)}%`;
}

export function formatDate(value: string | null | undefined, timezone: string): string | null {
  if (!value) return null;
  const date = new Date(value.length === 10 ? `${value}T12:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', timeZone: timezone }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/** "Good morning" / "Good afternoon" / "Good evening" for the hour in `timezone`. */
export function greetingFor(timezone: string, now: Date = new Date()): string {
  let hour = now.getUTCHours();
  try {
    hour = Number(
      new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', hourCycle: 'h23', timeZone: timezone }).format(now),
    );
  } catch {
    // keep UTC hour
  }
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function firstName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return trimmed;
  if (trimmed.includes('@')) return trimmed.split('@')[0] ?? trimmed;
  return trimmed.split(/\s+/)[0] ?? trimmed;
}
