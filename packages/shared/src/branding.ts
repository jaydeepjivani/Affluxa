export const BRANDING_ASSET_KEYS = [
  'logo_login',
  'logo_navigation',
  'logo_light',
  'logo_dark',
  'logo_email',
  'favicon',
  'avatar_default',
] as const;

export type BrandingAssetKey = (typeof BRANDING_ASSET_KEYS)[number];

export const ALLOWED_ASSET_CONTENT_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
  'image/x-icon',
] as const;

export type BrandingThemeColors = {
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  background_color: string;
  text_color: string;
  sidebar_color: string;
  button_color: string;
  link_color: string;
};

export const DEFAULT_BRANDING_THEME: BrandingThemeColors = {
  primary_color: '#2F6B4F',
  secondary_color: '#1C3228',
  accent_color: '#C4A35A',
  background_color: '#F4EFE6',
  text_color: '#142019',
  sidebar_color: '#0F1C17',
  button_color: '#2F6B4F',
  link_color: '#2F6B4F',
};

const HEX = /^#[0-9A-Fa-f]{6}$/;

export function validateBrandingTheme(
  input: unknown,
): { ok: true; value: BrandingThemeColors } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Theme payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const value: BrandingThemeColors = { ...DEFAULT_BRANDING_THEME };
  for (const key of Object.keys(DEFAULT_BRANDING_THEME) as (keyof BrandingThemeColors)[]) {
    const raw = String(data[key] ?? DEFAULT_BRANDING_THEME[key]);
    if (!HEX.test(raw)) {
      return { ok: false, error: `${key} must be a #RRGGBB hex color.` };
    }
    value[key] = raw.toUpperCase().replace(/^#/, '#').replace(/[a-f]/g, (c) => c.toUpperCase());
    value[key] = `#${raw.slice(1).toUpperCase()}`;
  }
  return { ok: true, value };
}

export function validateAssetUpload(meta: {
  asset_key: string;
  content_type: string;
  byte_size: number;
}): { ok: true } | { ok: false; error: string } {
  if (!BRANDING_ASSET_KEYS.includes(meta.asset_key as BrandingAssetKey)) {
    return { ok: false, error: 'Unknown asset_key.' };
  }
  if (!ALLOWED_ASSET_CONTENT_TYPES.includes(meta.content_type as (typeof ALLOWED_ASSET_CONTENT_TYPES)[number])) {
    return { ok: false, error: 'Unsupported content_type.' };
  }
  if (meta.byte_size <= 0 || meta.byte_size > 5 * 1024 * 1024) {
    return { ok: false, error: 'Asset must be between 1 byte and 5MB.' };
  }
  return { ok: true };
}

/** CSS variables both admin and affiliate clients consume from published theme. */
export function themeToCssVariables(theme: BrandingThemeColors): Record<string, string> {
  return {
    '--brand-primary': theme.primary_color,
    '--brand-secondary': theme.secondary_color,
    '--brand-accent': theme.accent_color,
    '--brand-background': theme.background_color,
    '--brand-text': theme.text_color,
    '--brand-sidebar': theme.sidebar_color,
    '--brand-button': theme.button_color,
    '--brand-link': theme.link_color,
  };
}
