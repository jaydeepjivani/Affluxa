import type { BrandingThemeColors, SystemSettings, SystemThemeMode } from '@affluxa/shared';

/**
 * View helpers for the /system editor: an editable draft of the settings, the
 * diff against what is saved, client-side checks that mirror the server's
 * validation, and the format/contrast previews. Pure functions, no I/O.
 */

export type FooterRow = { id: string; label: string; href: string };

export type SettingsDraft = {
  system_name: string;
  tagline: string;
  description: string;
  support_email: string;
  support_phone: string;
  website_url: string;
  copyright_text: string;
  footer_links: FooterRow[];
  timezone: string;
  currency: string;
  date_format: string;
  number_format: string;
  language: string;
  theme_mode: SystemThemeMode;
  maintenance_mode: boolean;
};

export type DraftTextField = Exclude<keyof SettingsDraft, 'footer_links' | 'maintenance_mode' | 'theme_mode'>;

export type SystemAssetView = {
  asset_key: string;
  content_type: string;
  byte_size: number;
  updated_at: string | null;
};

export type SystemHistoryEntry = {
  id: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  actor_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

export const SYSTEM_TABS = [
  { key: 'general', label: 'General' },
  { key: 'contact', label: 'Contact & footer' },
  { key: 'regional', label: 'Regional' },
  { key: 'branding', label: 'Branding' },
  { key: 'assets', label: 'Assets' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'history', label: 'History' },
] as const;

export type SystemTab = (typeof SYSTEM_TABS)[number]['key'];

/** Which tab holds each settings field (for unsaved dots and jumping to errors). */
export const FIELD_TAB: Record<keyof SettingsDraft, SystemTab> = {
  system_name: 'general',
  tagline: 'general',
  description: 'general',
  support_email: 'contact',
  support_phone: 'contact',
  website_url: 'contact',
  copyright_text: 'contact',
  footer_links: 'contact',
  timezone: 'regional',
  currency: 'regional',
  date_format: 'regional',
  number_format: 'regional',
  language: 'regional',
  theme_mode: 'branding',
  maintenance_mode: 'maintenance',
};

export const BRANDING_COLOR_FIELDS: Array<{ key: keyof BrandingThemeColors; label: string }> = [
  { key: 'primary_color', label: 'Primary' },
  { key: 'secondary_color', label: 'Secondary' },
  { key: 'accent_color', label: 'Accent' },
  { key: 'background_color', label: 'Background' },
  { key: 'text_color', label: 'Text' },
  { key: 'sidebar_color', label: 'Sidebar' },
  { key: 'button_color', label: 'Button' },
  { key: 'link_color', label: 'Link' },
];

export const ASSET_LABELS: Record<string, { label: string; hint: string }> = {
  logo_login: { label: 'Login logo', hint: 'Wide logo for sign-in screens' },
  logo_navigation: { label: 'Navigation logo', hint: 'Square mark, 64×64' },
  logo_light: { label: 'Light logo', hint: 'For light backgrounds' },
  logo_dark: { label: 'Dark logo', hint: 'For dark backgrounds' },
  logo_email: { label: 'Email logo', hint: '600×200 PNG' },
  favicon: { label: 'Favicon', hint: '32×32 ICO' },
  avatar_default: { label: 'Default avatar', hint: '256×256' },
};

export const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

let rowSeq = 0;
export function newFooterRow(label = '', href = ''): FooterRow {
  rowSeq += 1;
  return { id: `row-${rowSeq}`, label, href };
}

export function toDraft(settings: SystemSettings): SettingsDraft {
  return {
    system_name: settings.system_name,
    tagline: settings.tagline,
    description: settings.description,
    support_email: settings.support_email ?? '',
    support_phone: settings.support_phone ?? '',
    website_url: settings.website_url ?? '',
    copyright_text: settings.copyright_text,
    footer_links: settings.footer_links.map((link, index) => ({
      id: `saved-${index}`,
      label: link.label,
      href: link.href,
    })),
    timezone: settings.timezone,
    currency: settings.currency,
    date_format: settings.date_format,
    number_format: settings.number_format,
    language: settings.language,
    theme_mode: settings.theme_mode,
    maintenance_mode: settings.maintenance_mode,
  };
}

function isBlankRow(row: FooterRow): boolean {
  return !row.label.trim() && !row.href.trim();
}

/** Same "Label https://…" lines that parseFooterLinks reads on the server. */
export function serializeFooterRows(rows: readonly FooterRow[]): string {
  return rows
    .filter((row) => !isBlankRow(row))
    .map((row) => `${row.label.trim()} ${row.href.trim()}`)
    .join('\n');
}

export type DraftChange = { key: keyof SettingsDraft; before: string; after: string };

function display(value: string | boolean): string {
  if (typeof value === 'boolean') return value ? 'on' : 'off';
  return value.trim() ? value.trim() : '—';
}

function footerSummary(rows: readonly FooterRow[]): string {
  const labels = rows.filter((row) => !isBlankRow(row)).map((row) => row.label.trim() || '(no label)');
  return labels.length ? labels.join(', ') : '—';
}

/** Normalises like the server action (trims, uppercases currency) before comparing. */
function comparable(draft: SettingsDraft, key: keyof SettingsDraft): string {
  if (key === 'footer_links') return serializeFooterRows(draft.footer_links);
  if (key === 'maintenance_mode') return draft.maintenance_mode ? 'on' : 'off';
  if (key === 'currency') return draft.currency.trim().toUpperCase();
  return String(draft[key]).trim();
}

export function diffDrafts(saved: SettingsDraft, draft: SettingsDraft): DraftChange[] {
  return (Object.keys(FIELD_TAB) as Array<keyof SettingsDraft>)
    .filter((key) => comparable(saved, key) !== comparable(draft, key))
    .map((key) => {
      if (key === 'footer_links') {
        return { key, before: footerSummary(saved.footer_links), after: footerSummary(draft.footer_links) };
      }
      return {
        key,
        before: display(saved[key] as string | boolean),
        after: display(draft[key] as string | boolean),
      };
    });
}

export type DraftErrors = Partial<Record<keyof SettingsDraft, string>> & {
  footerRows?: Record<string, string>;
};

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Mirrors validateSystemSettings / parseFooterLinks so problems show inline before saving. */
export function validateDraft(draft: SettingsDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (!draft.system_name.trim()) errors.system_name = 'System name is required.';
  const currency = draft.currency.trim();
  if (currency && !/^[A-Za-z]{3}$/.test(currency)) {
    errors.currency = 'Currency must be a 3-letter code.';
  }
  if (draft.support_email.trim() && !EMAIL.test(draft.support_email.trim())) {
    errors.support_email = 'Enter a valid email address.';
  }
  const rowErrors: Record<string, string> = {};
  for (const row of draft.footer_links) {
    if (isBlankRow(row)) continue;
    if (!row.label.trim()) rowErrors[row.id] = 'Add a label for this link.';
    else if (!/^https:\/\/\S+$/.test(row.href.trim())) rowErrors[row.id] = 'Use an https:// URL.';
  }
  if (Object.keys(rowErrors).length) {
    errors.footerRows = rowErrors;
    errors.footer_links = 'Footer links need a label and an https:// URL.';
  }
  return errors;
}

export function hasDraftErrors(errors: DraftErrors): boolean {
  return Object.keys(errors).some((key) => key !== 'footerRows');
}

function luminance(hex: string): number {
  const channels = [1, 3, 5]
    .map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** WCAG contrast ratio between two #RRGGBB colors, or null when either is invalid. */
export function contrastRatio(a: string, b: string): number | null {
  if (!HEX_COLOR.test(a) || !HEX_COLOR.test(b)) return null;
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function contrastLabel(ratio: number | null): { label: string; tone: 'ok' | 'warn' | 'bad' } {
  if (ratio == null) return { label: 'Invalid color', tone: 'bad' };
  if (ratio >= 4.5) return { label: 'AA pass', tone: 'ok' };
  if (ratio >= 3) return { label: 'AA large text only', tone: 'warn' };
  return { label: 'Fails AA', tone: 'bad' };
}

/** Readable text color for a solid background. */
export function textOn(hex: string): string {
  return HEX_COLOR.test(hex) && luminance(hex) > 0.4 ? '#18181B' : '#FFFFFF';
}

export function formatDateExample(format: string, date: Date): string {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return format.replace('YYYY', yyyy).replace('MM', mm).replace('DD', dd);
}

export function formatMoneyExample(locale: string, currency: string): string {
  const code = /^[A-Za-z]{3}$/.test(currency.trim()) ? currency.trim().toUpperCase() : 'EUR';
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: code }).format(1234567.89);
  } catch {
    return '—';
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Timestamp in the platform's reporting timezone (falls back to UTC if the zone is invalid). */
export function formatTimestamp(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const options: Intl.DateTimeFormatOptions = {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  };
  try {
    return new Intl.DateTimeFormat('en-GB', { ...options, timeZone }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(date);
  }
}

/** Short "what changed" line for an audit entry. */
export function summarizeHistory(entry: SystemHistoryEntry): string {
  const keys = entry.metadata.keys;
  if (Array.isArray(keys) && keys.length) return keys.map(String).join(', ');
  const fields = Object.keys(entry.metadata);
  return fields.length ? fields.join(', ') : '—';
}

/** Options list that always contains the saved value, so nothing is silently replaced. */
export function withCurrent<T extends { value: string; label: string }>(options: readonly T[], current: string): Array<{ value: string; label: string }> {
  if (!current || options.some((option) => option.value === current)) return [...options];
  return [{ value: current, label: current }, ...options];
}
