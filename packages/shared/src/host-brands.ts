import { normalizeHost } from './tracking-host-gate';
import {
  BRANDING_ASSET_KEYS,
  DEFAULT_BRANDING_THEME,
  validateAssetUpload,
  validateBrandingTheme,
  type BrandingAssetKey,
  type BrandingThemeColors,
} from './branding';
import type { SystemSettings } from './system-settings';

/**
 * Public skins for the two company domains. The request host picks one record
 * in memory. Unknown hosts (localhost, preview URLs) keep the shared platform
 * settings instead of pretending to be one of the companies.
 */
export const HOST_BRAND_HOSTS = ['leads.adafftech.com', 'crm.adtekneka.com'] as const;

export type HostBrandHostname = (typeof HOST_BRAND_HOSTS)[number];

export type HostBrand = {
  hostname: HostBrandHostname;
  label: string;
  system_name: string;
  tagline: string;
  description: string;
  support_email: string | null;
  support_phone: string | null;
  copyright_text: string;
  logo_url: string | null;
  favicon_url: string | null;
  colors: BrandingThemeColors;
};

export type HostBrandStatus = 'builtin' | 'draft' | 'published';

export type HostBrandDraft = HostBrand & {
  status: HostBrandStatus;
  /** True when a published snapshot exists, so a draft save does not change the live site. */
  live: boolean;
};

const ADAFFTECH_COLORS: BrandingThemeColors = {
  primary_color: '#0E7A4B',
  secondary_color: '#12352A',
  accent_color: '#D4A017',
  background_color: '#F4F7F4',
  text_color: '#12211A',
  sidebar_color: '#10261C',
  button_color: '#0E7A4B',
  link_color: '#0C6A41',
};

const ADTEKNEKA_COLORS: BrandingThemeColors = {
  primary_color: '#1D4ED8',
  secondary_color: '#0F2744',
  accent_color: '#E08A00',
  background_color: '#F4F7FB',
  text_color: '#0E1726',
  sidebar_color: '#0E1C33',
  button_color: '#1D4ED8',
  link_color: '#1E40AF',
};

export const DEFAULT_HOST_BRANDS: readonly HostBrand[] = [
  {
    hostname: 'leads.adafftech.com',
    label: 'Adafftech',
    system_name: 'Adafftech',
    tagline: 'Qualified leads, tracked to the close.',
    description: 'Lead distribution for Adafftech operators and partners.',
    support_email: null,
    support_phone: null,
    copyright_text: '',
    logo_url: null,
    favicon_url: null,
    colors: ADAFFTECH_COLORS,
  },
  {
    hostname: 'crm.adtekneka.com',
    label: 'Adtekneka',
    system_name: 'Adtekneka',
    tagline: 'Customers, campaigns, and a clear pipeline.',
    description: 'Customer operations for Adtekneka teams.',
    support_email: null,
    support_phone: null,
    copyright_text: '',
    logo_url: null,
    favicon_url: null,
    colors: ADTEKNEKA_COLORS,
  },
];

export function isHostBrandHostname(value: string): value is HostBrandHostname {
  return (HOST_BRAND_HOSTS as readonly string[]).includes(value);
}

export function defaultHostBrand(hostname: string): HostBrand | null {
  const host = normalizeHost(hostname);
  const found = DEFAULT_HOST_BRANDS.find((brand) => brand.hostname === host);
  if (!found) return null;
  return { ...found, colors: { ...found.colors } };
}

export function builtinHostBrandDrafts(): HostBrandDraft[] {
  return DEFAULT_HOST_BRANDS.map((brand) => ({
    ...brand,
    colors: { ...brand.colors },
    status: 'builtin',
    live: false,
  }));
}

export type HostBrandIdentityInput = {
  system_name: string;
  tagline: string;
  description: string;
  support_email: string;
  support_phone: string;
  copyright_text: string;
  logo_url: string;
  favicon_url: string;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseHttpsUrl(raw: string, label: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const value = raw.trim();
  if (!value) return { ok: true, value: null };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, error: `${label} must be an https URL.` };
  }
  if (url.protocol !== 'https:') return { ok: false, error: `${label} must be an https URL.` };
  if (url.username || url.password) return { ok: false, error: `${label} cannot include credentials.` };
  if (url.toString().length > 500) return { ok: false, error: `${label} is too long.` };
  return { ok: true, value: url.toString() };
}

export function validateHostBrandIdentity(
  input: HostBrandIdentityInput,
): { ok: true; value: Omit<HostBrand, 'hostname' | 'label' | 'colors'> } | { ok: false; error: string } {
  const system_name = input.system_name.trim();
  const tagline = input.tagline.trim();
  const description = input.description.trim();
  const support_phone = input.support_phone.trim();
  const copyright_text = input.copyright_text.trim();
  const support_email = input.support_email.trim();

  if (!system_name || system_name.length > 80) {
    return { ok: false, error: 'System name must be 1–80 characters.' };
  }
  if (tagline.length > 160) return { ok: false, error: 'Tagline must be 160 characters or fewer.' };
  if (description.length > 400) return { ok: false, error: 'Description must be 400 characters or fewer.' };
  if (support_phone.length > 40) return { ok: false, error: 'Support phone must be 40 characters or fewer.' };
  if (copyright_text.length > 160) return { ok: false, error: 'Copyright must be 160 characters or fewer.' };
  if (support_email && !EMAIL.test(support_email)) {
    return { ok: false, error: 'Support email must be a valid email address.' };
  }
  const logo = parseHttpsUrl(input.logo_url, 'Logo URL');
  if (!logo.ok) return logo;
  const favicon = parseHttpsUrl(input.favicon_url, 'Favicon URL');
  if (!favicon.ok) return favicon;

  return {
    ok: true,
    value: {
      system_name,
      tagline,
      description,
      support_email: support_email || null,
      support_phone: support_phone || null,
      copyright_text,
      logo_url: logo.value,
      favicon_url: favicon.value,
    },
  };
}

/** Live snapshot stored on the row. Invalid snapshots are ignored so a bad write cannot blank the skin. */
export function parsePublishedHostBrand(input: unknown): Omit<HostBrand, 'hostname' | 'label'> | null {
  if (!input || typeof input !== 'object') return null;
  const data = input as Record<string, unknown>;
  const identity = validateHostBrandIdentity({
    system_name: String(data.system_name ?? ''),
    tagline: String(data.tagline ?? ''),
    description: String(data.description ?? ''),
    support_email: String(data.support_email ?? ''),
    support_phone: String(data.support_phone ?? ''),
    copyright_text: String(data.copyright_text ?? ''),
    logo_url: String(data.logo_url ?? ''),
    favicon_url: String(data.favicon_url ?? ''),
  });
  if (!identity.ok) return null;
  const colors = validateBrandingTheme(data.colors ?? data);
  if (!colors.ok) return null;
  return { ...identity.value, colors: colors.value };
}

export function resolveHostBrand(hostname: string, publishedByHost: Record<string, unknown> | null | undefined): HostBrand | null {
  const base = defaultHostBrand(hostname);
  if (!base) return null;
  const host = base.hostname;
  const published = parsePublishedHostBrand(publishedByHost?.[host]);
  if (!published) return base;
  return { ...base, ...published, hostname: base.hostname, label: base.label, colors: published.colors };
}

export function applyHostBrandEdit(
  base: HostBrand,
  edit: { identity?: HostBrandIdentityInput | null; colors?: unknown },
): { ok: true; value: HostBrand } | { ok: false; error: string } {
  let next: HostBrand = { ...base, colors: { ...base.colors } };
  if (edit.identity) {
    const identity = validateHostBrandIdentity(edit.identity);
    if (!identity.ok) return identity;
    next = { ...next, ...identity.value };
  }
  if (edit.colors !== undefined && edit.colors !== null) {
    const colors = validateBrandingTheme(edit.colors);
    if (!colors.ok) return colors;
    next = { ...next, colors: colors.value };
  }
  return { ok: true, value: next };
}

export function resetHostBrandSections(
  current: HostBrand,
  sections: { identity: boolean; colors: boolean },
): HostBrand {
  const base = defaultHostBrand(current.hostname) ?? current;
  return {
    ...current,
    ...(sections.identity
      ? {
          system_name: base.system_name,
          tagline: base.tagline,
          description: base.description,
          support_email: base.support_email,
          support_phone: base.support_phone,
          copyright_text: base.copyright_text,
          logo_url: base.logo_url,
          favicon_url: base.favicon_url,
        }
      : {}),
    colors: sections.colors ? { ...base.colors } : { ...current.colors },
  };
}

export function hostBrandSnapshot(brand: HostBrand): Omit<HostBrand, 'hostname' | 'label'> {
  return {
    system_name: brand.system_name,
    tagline: brand.tagline,
    description: brand.description,
    support_email: brand.support_email,
    support_phone: brand.support_phone,
    copyright_text: brand.copyright_text,
    logo_url: brand.logo_url,
    favicon_url: brand.favicon_url,
    colors: { ...brand.colors },
  };
}

/** Overlay the host skin onto shared settings for signed-out pages. Regional settings stay shared. */
export function presentSettingsForHost(settings: SystemSettings, brand: HostBrand | null): SystemSettings {
  if (!brand) return settings;
  return {
    ...settings,
    system_name: brand.system_name,
    tagline: brand.tagline,
    description: brand.description || settings.description,
    support_email: brand.support_email,
    support_phone: brand.support_phone,
    copyright_text: brand.copyright_text,
  };
}

/** Asset metadata is stored per hostname. The type and size rules stay on validateAssetUpload. */
export function validateHostAsset(meta: {
  hostname: string;
  asset_key: string;
  content_type: string;
  byte_size: number;
}): { ok: true; value: { hostname: HostBrandHostname; asset_key: BrandingAssetKey; content_type: string; byte_size: number } } | { ok: false; error: string } {
  const hostname = normalizeHost(meta.hostname);
  if (!isHostBrandHostname(hostname)) {
    return { ok: false, error: 'Unknown hostname.' };
  }
  const asset = validateAssetUpload({
    asset_key: meta.asset_key,
    content_type: meta.content_type,
    byte_size: meta.byte_size,
  });
  if (!asset.ok) return asset;
  return {
    ok: true,
    value: {
      hostname,
      asset_key: meta.asset_key as BrandingAssetKey,
      content_type: meta.content_type,
      byte_size: meta.byte_size,
    },
  };
}

export function isBrandingAssetKey(value: string): value is BrandingAssetKey {
  return (BRANDING_ASSET_KEYS as readonly string[]).includes(value);
}

export function hostBrandsDiffer(left: BrandingThemeColors, right: BrandingThemeColors): boolean {
  return (Object.keys(DEFAULT_BRANDING_THEME) as (keyof BrandingThemeColors)[]).some(
    (key) => left[key].toUpperCase() !== right[key].toUpperCase(),
  );
}
