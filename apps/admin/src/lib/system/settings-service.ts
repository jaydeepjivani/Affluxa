import {
  DEFAULT_SYSTEM_SETTINGS,
  auditChangeMetadata,
  validateSystemSettings,
  type SystemSettings,
} from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';

const SETTINGS_TTL_MS = 30_000;
let settingsCache: { at: number; value: SystemSettings } | null = null;

export function clearSystemSettingsCache(): void {
  settingsCache = null;
}

export async function getSystemSettings(): Promise<SystemSettings> {
  if (settingsCache && settingsCache.at + SETTINGS_TTL_MS > Date.now()) return settingsCache.value;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('system_settings')
    .select(
      'system_name, tagline, description, support_email, support_phone, website_url, copyright_text, footer_links, timezone, currency, date_format, number_format, language, theme_mode, maintenance_mode',
    )
    .eq('id', 1)
    .maybeSingle();

  if (error || !data) {
    return DEFAULT_SYSTEM_SETTINGS;
  }

  const parsed = validateSystemSettings(data);
  if (!parsed.ok) return DEFAULT_SYSTEM_SETTINGS;
  settingsCache = { at: Date.now(), value: parsed.value };
  return parsed.value;
}

export async function updateSystemSettings(
  input: unknown,
  actorId: string,
): Promise<{ ok: true; value: SystemSettings } | { ok: false; error: string }> {
  const parsed = validateSystemSettings(input);
  if (!parsed.ok) {
    return parsed;
  }

  const supabase = await createClient();
  const { data: current } = await supabase
    .from('system_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (current) {
    await supabase.from('system_settings_history').insert({
      actor_id: actorId,
      snapshot: current,
    });
  }

  const { error } = await supabase
    .from('system_settings')
    .update({
      ...parsed.value,
      published_at: new Date().toISOString(),
    })
    .eq('id', 1);

  if (error) {
    return { ok: false, error: 'Failed to persist system settings.' };
  }

  await supabase.from('admin_audit_logs').insert({
    actor_id: actorId,
    action: 'system_settings.update',
    resource_type: 'system_settings',
    resource_id: '1',
    metadata: auditChangeMetadata(
      current
        ? Object.fromEntries(Object.keys(parsed.value).map((key) => [key, (current as Record<string, unknown>)[key]]))
        : null,
      parsed.value,
    ),
  });

  clearSystemSettingsCache();
  return { ok: true, value: parsed.value };
}
