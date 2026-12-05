'use server';

import { redirect } from 'next/navigation';
import { revalidatePath, updateTag } from 'next/cache';
import { validateHostAsset } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { createClient } from '@/lib/supabase/server';
import { HOST_ASSETS_CACHE_TAG } from '@/lib/system/host-assets';

function fail(message: string): never {
  redirect(`/system?tab=assets&error=${encodeURIComponent(message)}`);
}

export async function saveHostAssetAction(formData: FormData) {
  let profile;
  try {
    profile = await requirePermission('branding.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') redirect('/login');
    fail('You do not have permission to change brand assets.');
  }

  const file = formData.get('file');
  if (!(file instanceof File) || file.size <= 0) fail('Choose an image to assign.');
  const parsed = validateHostAsset({
    hostname: String(formData.get('hostname') ?? ''),
    asset_key: String(formData.get('asset_key') ?? ''),
    content_type: file.type || 'application/octet-stream',
    byte_size: file.size,
  });
  if (!parsed.ok) fail(parsed.error);

  const storagePath = `branding/${parsed.value.hostname}/${parsed.value.asset_key}/${Date.now()}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const supabase = await createClient();
  const uploaded = await supabase.storage.from('branding-private').upload(storagePath, bytes, {
    contentType: parsed.value.content_type,
    upsert: false,
  });
  if (uploaded.error) fail('Failed to store the file.');

  const { error } = await supabase.from('system_assets').upsert(
    {
      hostname: parsed.value.hostname,
      asset_key: parsed.value.asset_key,
      storage_path: storagePath,
      content_type: parsed.value.content_type,
      byte_size: parsed.value.byte_size,
      is_private: true,
      created_by: profile.id,
    },
    { onConflict: 'hostname,asset_key' },
  );
  if (error) fail('Failed to assign the file to this host.');

  await supabase.from('admin_audit_logs').insert({
    actor_id: profile.id,
    action: 'host_asset.assign',
    resource_type: 'system_assets',
    resource_id: `${parsed.value.hostname}:${parsed.value.asset_key}`,
    metadata: { content_type: parsed.value.content_type, byte_size: parsed.value.byte_size },
  });

  try {
    updateTag(HOST_ASSETS_CACHE_TAG);
  } catch {
    // The next hour refresh still picks up the row.
  }
  revalidatePath('/', 'layout');
  revalidatePath('/system');
  redirect('/system?tab=assets&saved=host-asset');
}
