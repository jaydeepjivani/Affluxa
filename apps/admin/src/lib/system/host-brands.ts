import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { headers } from 'next/headers';
import {
  applyHostBrandEdit,
  builtinHostBrandDrafts,
  defaultHostBrand,
  hostBrandSnapshot,
  isHostBrandHostname,
  parsePublishedHostBrand,
  resolveHostBrand,
  type HostBrand,
  type HostBrandDraft,
  type HostBrandHostname,
  type HostBrandIdentityInput,
} from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { createServiceClient } from '@/lib/supabase/service';

export const HOST_BRANDS_CACHE_TAG = 'host-brands';

const COLUMNS =
  'hostname, label, system_name, tagline, description, support_email, support_phone, copyright_text, logo_url, favicon_url, primary_color, secondary_color, accent_color, background_color, text_color, sidebar_color, button_color, link_color, status, published';

type HostBrandRow = {
  hostname: string;
  label: string;
  system_name: string;
  tagline: string;
  description: string;
  support_email: string | null;
  support_phone: string | null;
  copyright_text: string;
  logo_url: string | null;
  favicon_url: string | null;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  background_color: string;
  text_color: string;
  sidebar_color: string;
  button_color: string;
  link_color: string;
  status: string;
  published: unknown;
};

function colorsFromRow(row: HostBrandRow): HostBrand['colors'] {
  return {
    primary_color: row.primary_color,
    secondary_color: row.secondary_color,
    accent_color: row.accent_color,
    background_color: row.background_color,
    text_color: row.text_color,
    sidebar_color: row.sidebar_color,
    button_color: row.button_color,
    link_color: row.link_color,
  };
}

function draftFromRow(row: HostBrandRow, fallback: HostBrandDraft): HostBrandDraft | null {
  if (!isHostBrandHostname(row.hostname)) return null;
  const edited = applyHostBrandEdit(fallback, {
    identity: {
      system_name: row.system_name ?? '',
      tagline: row.tagline ?? '',
      description: row.description ?? '',
      support_email: row.support_email ?? '',
      support_phone: row.support_phone ?? '',
      copyright_text: row.copyright_text ?? '',
      logo_url: row.logo_url ?? '',
      favicon_url: row.favicon_url ?? '',
    },
    colors: colorsFromRow(row),
  });
  if (!edited.ok) return { ...fallback, live: parsePublishedHostBrand(row.published) !== null };
  return {
    ...edited.value,
    label: row.label || fallback.label,
    status: row.status === 'published' ? 'published' : 'draft',
    live: parsePublishedHostBrand(row.published) !== null,
  };
}

export function mergeHostBrandRows(rows: HostBrandRow[]): HostBrandDraft[] {
  const byHost = new Map(rows.map((row) => [row.hostname, row]));
  return builtinHostBrandDrafts().map((fallback) => {
    const row = byHost.get(fallback.hostname);
    if (!row) return fallback;
    return draftFromRow(row, fallback) ?? fallback;
  });
}

async function readPublishedMap(): Promise<Record<string, unknown>> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from('host_brands').select('hostname, published').not('published', 'is', null);
  if (error) throw new Error(error.message);
  const map: Record<string, unknown> = {};
  for (const row of data ?? []) {
    if (typeof row.hostname === 'string') map[row.hostname] = row.published;
  }
  return map;
}

const readPublishedMapCached = unstable_cache(readPublishedMap, ['host-brands-published-v1'], {
  revalidate: 3600,
  tags: [HOST_BRANDS_CACHE_TAG],
});

/** Skip repeat lookups for a minute when the table is not there yet. A success is cached for an hour. */
let publishedRetryAt = 0;

/** Published snapshots only. Cookie-free so the shell does not wait on the user session. */
export async function loadPublishedHostBrands(): Promise<Record<string, unknown>> {
  if (!hasServiceRoleConfigured()) return {};
  if (Date.now() < publishedRetryAt) return {};
  try {
    return await readPublishedMapCached();
  } catch {
    publishedRetryAt = Date.now() + 60_000;
    return {};
  }
}

/** The skin for this request's host, or null when the host is not one of the two company domains. */
export const resolveRequestHostBrand = cache(async (): Promise<HostBrand | null> => {
  let host = '';
  try {
    const headerStore = await headers();
    host = headerStore.get('x-forwarded-host') ?? headerStore.get('host') ?? '';
  } catch {
    return null;
  }
  const published = await loadPublishedHostBrands();
  return resolveHostBrand(host, published);
});

export async function listHostBrandDrafts(): Promise<HostBrandDraft[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from('host_brands').select(COLUMNS);
    if (error || !data) return builtinHostBrandDrafts();
    return mergeHostBrandRows(data as HostBrandRow[]);
  } catch {
    return builtinHostBrandDrafts();
  }
}

export type HostBrandWrite = {
  hostname: HostBrandHostname;
  brand: HostBrand;
  status: 'draft' | 'published';
};

export function brandToRow(write: HostBrandWrite): Record<string, unknown> {
  const { brand } = write;
  const base = defaultHostBrand(brand.hostname);
  return {
    hostname: brand.hostname,
    label: base?.label ?? brand.label,
    system_name: brand.system_name,
    tagline: brand.tagline,
    description: brand.description,
    support_email: brand.support_email,
    support_phone: brand.support_phone,
    copyright_text: brand.copyright_text,
    logo_url: brand.logo_url,
    favicon_url: brand.favicon_url,
    ...brand.colors,
    status: write.status,
    ...(write.status === 'published'
      ? { published: hostBrandSnapshot(brand), published_at: new Date().toISOString() }
      : {}),
  };
}

export function identityFromForm(formData: FormData): HostBrandIdentityInput {
  const read = (key: string) => {
    const value = formData.get(key);
    return typeof value === 'string' ? value : '';
  };
  return {
    system_name: read('system_name'),
    tagline: read('tagline'),
    description: read('description'),
    support_email: read('support_email'),
    support_phone: read('support_phone'),
    copyright_text: read('copyright_text'),
    logo_url: read('logo_url'),
    favicon_url: read('favicon_url'),
  };
}

export function colorsFromForm(formData: FormData): HostBrand['colors'] {
  const read = (key: string) => {
    const value = formData.get(key);
    return typeof value === 'string' ? value : '';
  };
  return {
    primary_color: read('primary_color'),
    secondary_color: read('secondary_color'),
    accent_color: read('accent_color'),
    background_color: read('background_color'),
    text_color: read('text_color'),
    sidebar_color: read('sidebar_color'),
    button_color: read('button_color'),
    link_color: read('link_color'),
  };
}
