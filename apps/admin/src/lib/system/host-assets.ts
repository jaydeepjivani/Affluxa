import { unstable_cache } from 'next/cache';
import { headers } from 'next/headers';
import { isBrandingAssetKey, type BrandingAssetKey } from '@affluxa/shared';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { createServiceClient } from '@/lib/supabase/service';

export const HOST_ASSETS_CACHE_TAG = 'host-assets';

export type StoredHostAsset = {
  storage_path: string;
  content_type: string;
};

export type HostAssetIndex = Record<string, Partial<Record<BrandingAssetKey, StoredHostAsset>>>;

/** Same-origin path. The route reads the request host and returns that host's file. */
export function hostAssetUrl(assetKey: BrandingAssetKey): string {
  return `/brand-asset/${assetKey}`;
}

async function readHostAssetIndex(): Promise<HostAssetIndex> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from('system_assets').select('hostname, asset_key, storage_path, content_type');
  if (error) throw new Error(error.message);
  const index: HostAssetIndex = {};
  for (const row of data ?? []) {
    const hostname = typeof row.hostname === 'string' ? row.hostname : '';
    const assetKey = typeof row.asset_key === 'string' ? row.asset_key : '';
    const storagePath = typeof row.storage_path === 'string' ? row.storage_path : '';
    const contentType = typeof row.content_type === 'string' ? row.content_type : '';
    if (!hostname || !isBrandingAssetKey(assetKey) || !storagePath) continue;
    index[hostname] ??= {};
    index[hostname][assetKey] = { storage_path: storagePath, content_type: contentType };
  }
  return index;
}

const readHostAssetIndexCached = unstable_cache(readHostAssetIndex, ['host-assets-v1'], {
  revalidate: 3600,
  tags: [HOST_ASSETS_CACHE_TAG],
});

let assetRetryAt = 0;

export async function loadHostAssetIndex(): Promise<HostAssetIndex> {
  if (!hasServiceRoleConfigured()) return {};
  if (Date.now() < assetRetryAt) return {};
  try {
    return await readHostAssetIndexCached();
  } catch {
    assetRetryAt = Date.now() + 60_000;
    return {};
  }
}

function hostnameFrom(value: string): string {
  const first = value.split(',')[0]?.trim().toLowerCase() ?? '';
  return first.replace(/:\d+$/, '').replace(/\.$/, '');
}

export async function requestHostname(): Promise<string> {
  try {
    const headerStore = await headers();
    return hostnameFrom(headerStore.get('x-forwarded-host') ?? headerStore.get('host') ?? '');
  } catch {
    return '';
  }
}

/** Public URL for this request's host asset, or null when that host has no file of this type. */
export async function requestHostAssetUrl(assetKey: BrandingAssetKey): Promise<string | null> {
  const hostname = await requestHostname();
  if (!hostname) return null;
  const index = await loadHostAssetIndex();
  return index[hostname]?.[assetKey] ? hostAssetUrl(assetKey) : null;
}

export async function requestHostAsset(assetKey: string): Promise<{ hostname: string; asset: StoredHostAsset } | null> {
  if (!isBrandingAssetKey(assetKey)) return null;
  const hostname = await requestHostname();
  if (!hostname) return null;
  const index = await loadHostAssetIndex();
  const asset = index[hostname]?.[assetKey];
  if (!asset) return null;
  return { hostname, asset };
}
