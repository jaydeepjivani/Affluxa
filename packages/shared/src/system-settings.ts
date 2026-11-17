export const SYSTEM_THEME_MODES = ['light', 'dark', 'system'] as const;
export type SystemThemeMode = (typeof SYSTEM_THEME_MODES)[number];

export type FooterLink = { label: string; href: string };

export type SystemSettings = {
  system_name: string;
  tagline: string;
  description: string;
  support_email: string | null;
  support_phone: string | null;
  website_url: string | null;
  copyright_text: string;
  footer_links: FooterLink[];
  timezone: string;
  currency: string;
  date_format: string;
  number_format: string;
  language: string;
  theme_mode: SystemThemeMode;
  maintenance_mode: boolean;
};

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  system_name: 'AFFLUXA',
  tagline: 'Connect. Track. Optimize. Grow.',
  description: '',
  support_email: null,
  support_phone: null,
  website_url: null,
  copyright_text: '',
  footer_links: [],
  timezone: 'UTC',
  currency: 'USD',
  date_format: 'YYYY-MM-DD',
  number_format: 'en-US',
  language: 'en',
  theme_mode: 'system',
  maintenance_mode: false,
};

export type SystemSettingsValidation =
  | { ok: true; value: SystemSettings }
  | { ok: false; error: string };

function isFooterLinks(value: unknown): value is FooterLink[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        item &&
        typeof item === 'object' &&
        typeof (item as FooterLink).label === 'string' &&
        typeof (item as FooterLink).href === 'string' &&
        (item as FooterLink).href.startsWith('https://'),
    )
  );
}

export function validateSystemSettings(input: unknown): SystemSettingsValidation {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Settings payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const system_name = String(data.system_name ?? '').trim();
  if (!system_name) {
    return { ok: false, error: 'system_name is required.' };
  }

  const theme_mode = String(data.theme_mode ?? 'system');
  if (!SYSTEM_THEME_MODES.includes(theme_mode as SystemThemeMode)) {
    return { ok: false, error: 'theme_mode is invalid.' };
  }

  const footer_links = data.footer_links ?? [];
  if (!isFooterLinks(footer_links)) {
    return {
      ok: false,
      error: 'footer_links must be an array of {label, https href}.',
    };
  }

  const currency = String(data.currency ?? 'USD').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    return { ok: false, error: 'currency must be a 3-letter code.' };
  }

  return {
    ok: true,
    value: {
      system_name,
      tagline: String(data.tagline ?? ''),
      description: String(data.description ?? ''),
      support_email: data.support_email == null ? null : String(data.support_email),
      support_phone: data.support_phone == null ? null : String(data.support_phone),
      website_url: data.website_url == null ? null : String(data.website_url),
      copyright_text: String(data.copyright_text ?? ''),
      footer_links,
      timezone: String(data.timezone ?? 'UTC'),
      currency,
      date_format: String(data.date_format ?? 'YYYY-MM-DD'),
      number_format: String(data.number_format ?? 'en-US'),
      language: String(data.language ?? 'en'),
      theme_mode: theme_mode as SystemThemeMode,
      maintenance_mode: Boolean(data.maintenance_mode),
    },
  };
}
