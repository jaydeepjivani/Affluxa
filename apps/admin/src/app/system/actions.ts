'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import {
  DEFAULT_BRANDING_THEME,
  auditChangeMetadata,
  validateBrandingTheme,
  type BrandingThemeColors,
} from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { updateSystemSettings } from '@/lib/system/settings-service';
import { parseFooterLinks } from '@/lib/system/footer-links';
import { createClient } from '@/lib/supabase/server';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

function themeSnapshot(row: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!row) return null;
  return Object.fromEntries([...Object.keys(DEFAULT_BRANDING_THEME), 'status'].map((key) => [key, row[key] ?? null]));
}

function emptyToNull(value: string): string | null {
  return value ? value : null;
}

async function requireSettingsEditor() {
  try {
    return await requirePermission('system.settings.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/system?error=You do not have permission to change system settings.');
  }
}

export async function saveSystemSettingsAction(formData: FormData) {
  const profile = await requireSettingsEditor();
  const footer = parseFooterLinks(formString(formData, 'footer_links'));
  if (!footer.ok) {
    redirect(`/system?error=${encodeURIComponent(footer.error)}`);
  }

  const result = await updateSystemSettings(
    {
      system_name: formString(formData, 'system_name'),
      tagline: formString(formData, 'tagline'),
      description: formString(formData, 'description'),
      support_email: emptyToNull(formString(formData, 'support_email')),
      support_phone: emptyToNull(formString(formData, 'support_phone')),
      website_url: emptyToNull(formString(formData, 'website_url')),
      copyright_text: formString(formData, 'copyright_text'),
      footer_links: footer.value,
      timezone: formString(formData, 'timezone') || 'UTC',
      currency: formString(formData, 'currency') || 'USD',
      date_format: formString(formData, 'date_format') || 'YYYY-MM-DD',
      number_format: formString(formData, 'number_format') || 'en-US',
      language: formString(formData, 'language') || 'en',
      theme_mode: formString(formData, 'theme_mode') || 'system',
      maintenance_mode: formData.get('maintenance_mode') === 'on',
    },
    profile.id,
  );

  if (!result.ok) {
    redirect(`/system?error=${encodeURIComponent(result.error)}`);
  }
  revalidatePath('/system');
  redirect('/system?saved=settings');
}

async function requireBrandingEditor() {
  try {
    return await requirePermission('branding.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/system?error=You do not have permission to change branding.');
  }
}

function themeFromForm(formData: FormData): BrandingThemeColors {
  const theme = { ...DEFAULT_BRANDING_THEME };
  for (const key of Object.keys(DEFAULT_BRANDING_THEME) as (keyof BrandingThemeColors)[]) {
    theme[key] = formString(formData, key) || DEFAULT_BRANDING_THEME[key];
  }
  return theme;
}

export async function saveBrandingThemeAction(formData: FormData) {
  const profile = await requireBrandingEditor();
  const action = formString(formData, 'action') || 'save';
  const supabase = await createClient();
  const { data: previous } = await supabase.from('branding_theme').select('*').eq('id', 1).maybeSingle();

  if (action === 'reset') {
    const { error } = await supabase
      .from('branding_theme')
      .update({ ...DEFAULT_BRANDING_THEME, status: 'draft', published_at: null })
      .eq('id', 1);
    if (error) {
      redirect('/system?error=Failed to reset branding theme.');
    }
    await supabase.from('admin_audit_logs').insert({
      actor_id: profile.id,
      action: 'branding.reset',
      resource_type: 'branding_theme',
      resource_id: '1',
      metadata: auditChangeMetadata(themeSnapshot(previous), { ...DEFAULT_BRANDING_THEME, status: 'draft' }),
    });
    revalidatePath('/system');
    redirect('/system?saved=branding-reset');
  }

  const parsed = validateBrandingTheme(themeFromForm(formData));
  if (!parsed.ok) {
    redirect(`/system?error=${encodeURIComponent(parsed.error)}`);
  }

  const status = action === 'publish' ? 'published' : 'draft';
  const { error } = await supabase
    .from('branding_theme')
    .update({
      ...parsed.value,
      status,
      published_at: action === 'publish' ? new Date().toISOString() : null,
    })
    .eq('id', 1);

  if (error) {
    redirect('/system?error=Failed to save branding theme.');
  }

  await supabase.from('admin_audit_logs').insert({
    actor_id: profile.id,
    action: `branding.${action}`,
    resource_type: 'branding_theme',
    resource_id: '1',
    metadata: auditChangeMetadata(themeSnapshot(previous), { ...parsed.value, status }),
  });
  revalidatePath('/system');
  redirect(`/system?saved=branding-${status}`);
}
