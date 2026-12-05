'use server';

import { redirect } from 'next/navigation';
import { revalidatePath, updateTag } from 'next/cache';
import {
  applyHostBrandEdit,
  auditChangeMetadata,
  defaultHostBrand,
  isHostBrandHostname,
  resetHostBrandSections,
  type HostBrand,
} from '@affluxa/shared';
import { requireAnyPermission, sessionAllows } from '@/lib/auth/authorize';
import { createClient } from '@/lib/supabase/server';
import {
  HOST_BRANDS_CACHE_TAG,
  brandToRow,
  colorsFromForm,
  identityFromForm,
  mergeHostBrandRows,
} from '@/lib/system/host-brands';

function fail(message: string): never {
  redirect(`/system?tab=hosts&error=${encodeURIComponent(message)}`);
}

async function requireHostEditor() {
  try {
    const profile = await requireAnyPermission(['system.settings.manage', 'branding.manage']);
    return {
      id: profile.id,
      settings: sessionAllows(profile, 'system.settings.manage'),
      branding: sessionAllows(profile, 'branding.manage'),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    fail('You do not have permission to change host branding.');
  }
}

async function loadBase(hostname: string): Promise<HostBrand> {
  const builtin = defaultHostBrand(hostname);
  if (!builtin || !isHostBrandHostname(hostname)) fail('Unknown hostname.');
  const supabase = await createClient();
  const { data } = await supabase.from('host_brands').select('*').eq('hostname', hostname).maybeSingle();
  if (!data) return builtin;
  const match = mergeHostBrandRows([data]).find((item) => item.hostname === hostname);
  if (!match) return builtin;
  const { status: _status, live: _live, ...brand } = match;
  return brand;
}

export async function saveHostBrandAction(formData: FormData) {
  const editor = await requireHostEditor();
  const hostname = String(formData.get('hostname') ?? '').trim().toLowerCase();
  if (!isHostBrandHostname(hostname)) fail('Unknown hostname.');
  const action = String(formData.get('action') ?? 'save');
  const base = await loadBase(hostname);

  let next = base;
  if (action === 'reset') {
    next = resetHostBrandSections(base, { identity: editor.settings, colors: editor.branding });
  } else {
    const edited = applyHostBrandEdit(base, {
      identity: editor.settings && formData.has('system_name') ? identityFromForm(formData) : null,
      colors: editor.branding && formData.has('primary_color') ? colorsFromForm(formData) : null,
    });
    if (!edited.ok) fail(edited.error);
    next = edited.value;
  }

  const publishing = action === 'publish';
  const supabase = await createClient();
  const { error } = await supabase.from('host_brands').upsert(
    brandToRow({
      hostname,
      brand: next,
      status: publishing ? 'published' : 'draft',
    }),
    { onConflict: 'hostname' },
  );

  if (error) fail('Failed to save this host.');

  const brandFields = (brand: HostBrand) => ({
    label: brand.label,
    system_name: brand.system_name,
    tagline: brand.tagline,
    description: brand.description,
    support_email: brand.support_email,
    support_phone: brand.support_phone,
    copyright_text: brand.copyright_text,
    logo_url: brand.logo_url,
    favicon_url: brand.favicon_url,
    ...brand.colors,
  });
  await supabase.from('admin_audit_logs').insert({
    actor_id: editor.id,
    action: publishing ? 'host_brand.publish' : action === 'reset' ? 'host_brand.reset' : 'host_brand.save',
    resource_type: 'host_brands',
    resource_id: hostname,
    metadata: auditChangeMetadata(brandFields(base), brandFields(next), {
      status: publishing ? 'published' : 'draft',
    }),
  });

  if (publishing) {
    try {
      updateTag(HOST_BRANDS_CACHE_TAG);
    } catch {
      // The cache tag is best-effort; the next hour refresh still picks up the row.
    }
    revalidatePath('/', 'layout');
  }
  revalidatePath('/system');
  const saved = publishing ? 'host-published' : action === 'reset' ? 'host-reset' : 'host-draft';
  redirect(`/system?tab=hosts&saved=${saved}`);
}
