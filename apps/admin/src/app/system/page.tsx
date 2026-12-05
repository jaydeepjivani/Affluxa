import { redirect } from 'next/navigation';
import {
  DEFAULT_SYSTEM_SETTINGS,
  builtinHostBrandDrafts,
  roleHasPermission,
  type AppRole,
  type BrandingThemeColors,
  type HostBrandDraft,
  type SystemSettings,
} from '@affluxa/shared';
import { requireAnyPermission } from '@/lib/auth/authorize';
import { listAuditLogsAll } from '@/lib/audit/audit-service';
import { getBrandingTheme } from '@/lib/system/branding-admin';
import { listHostBrandDrafts, resolveRequestHostBrand } from '@/lib/system/host-brands';
import { getSystemSettings } from '@/lib/system/settings-service';
import type { SystemAssetView, SystemHistoryEntry } from '@/lib/system/system-config-view';
import { createClient } from '@/lib/supabase/server';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { SystemConfigEditor } from '@/components/system-config-editor';

const SAVED_MESSAGE: Record<string, { text: string; kind: 'settings' | 'branding' }> = {
  settings: { text: 'System settings saved.', kind: 'settings' },
  'branding-draft': { text: 'Branding draft saved.', kind: 'branding' },
  'branding-published': { text: 'Branding theme published.', kind: 'branding' },
  'branding-reset': { text: 'Branding theme reset to defaults.', kind: 'branding' },
  'host-draft': { text: 'Host draft saved. The live site is unchanged until you publish.', kind: 'branding' },
  'host-published': { text: 'Host skin published.', kind: 'branding' },
  'host-reset': { text: 'Host draft reset to the built-in skin.', kind: 'branding' },
  'host-asset': { text: 'Logo assigned to that host.', kind: 'branding' },
};

const HISTORY_RESOURCES = ['system_settings', 'branding_theme', 'system_assets', 'host_brands'] as const;

async function getSystemAssets(): Promise<SystemAssetView[]> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from('system_assets')
      .select('hostname, asset_key, content_type, byte_size, updated_at');
    return (data ?? []).map((row) => ({
      hostname: String(row.hostname ?? ''),
      asset_key: String(row.asset_key),
      content_type: String(row.content_type),
      byte_size: Number(row.byte_size) || 0,
      updated_at: row.updated_at ? String(row.updated_at) : null,
    }));
  } catch {
    return [];
  }
}

/** Audit entries for settings, branding and assets, newest first. */
async function getSystemHistory(): Promise<SystemHistoryEntry[]> {
  const results = await Promise.all(
    HISTORY_RESOURCES.map((resource_type) => listAuditLogsAll({ resource_type }).catch(() => null)),
  );
  return results
    .flatMap((result) => (result && result.ok ? result.value : []))
    .map((item) => ({
      id: item.id,
      action: item.action,
      resource_type: item.resource_type,
      resource_id: item.resource_id,
      actor_id: item.actor_id,
      metadata: item.metadata,
      created_at: item.created_at,
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export default async function SystemPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string; tab?: string }>;
}) {
  let profile;
  try {
    profile = await requireAnyPermission(['system.settings.manage', 'branding.manage']);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    if (message === 'FORBIDDEN' || message === 'INACTIVE') {
      redirect('/login?error=forbidden');
    }
    throw error;
  }

  const params = await searchParams;
  let settings: SystemSettings = DEFAULT_SYSTEM_SETTINGS;
  let settingsNote: string | null = null;
  try {
    settings = await getSystemSettings();
  } catch (error) {
    settingsNote = error instanceof Error ? error.message : 'Settings could not be loaded.';
  }
  const [branding, assets, history, hostBrands, requestBrand] = await Promise.all([
    getBrandingTheme(),
    getSystemAssets(),
    getSystemHistory(),
    listHostBrandDrafts(),
    resolveRequestHostBrand(),
  ]);
  const saved = params.saved ? SAVED_MESSAGE[params.saved] : undefined;
  const userName = profile.display_name || profile.email || profile.id;

  return (
    <SystemConfigurationScreen
      shellBrand={requestBrand?.system_name}
      userName={userName}
      userId={profile.id}
      role={profile.role}
      permissions={profile.permissions}
      grants={profile.grants}
      settings={settings}
      branding={branding}
      assets={assets}
      history={history}
      error={params.error}
      settingsNote={settingsNote}
      saved={saved?.text}
      savedKey={saved?.kind}
      hostBrands={hostBrands}
      initialTab={params.tab}
    />
  );
}

export function SystemConfigurationScreen({
  shellBrand,
  userName,
  userId,
  role,
  permissions,
  grants,
  settings,
  branding,
  assets = [],
  history = [],
  error,
  settingsNote,
  saved,
  savedKey,
  hostBrands = builtinHostBrandDrafts(),
  initialTab,
}: {
  shellBrand?: string;
  userName: string;
  userId?: string;
  role: string;
  permissions?: readonly string[];
  grants?: readonly string[];
  settings: SystemSettings;
  branding: { colors: BrandingThemeColors; status: string };
  assets?: SystemAssetView[];
  history?: SystemHistoryEntry[];
  error?: string;
  settingsNote: string | null;
  saved?: string;
  savedKey?: 'settings' | 'branding';
  hostBrands?: HostBrandDraft[];
  initialTab?: string;
}) {
  const can = (permission: Parameters<typeof roleHasPermission>[1]) => {
    if (permissions) return permissions.includes(permission);
    try {
      return roleHasPermission(role as AppRole, permission);
    } catch {
      return false;
    }
  };
  return (
    <ClearAdminShell
      brand={shellBrand || settings.system_name}
      activeHref="/system"
      user={{ name: userName, detail: role, grants }}
      crumbs={[{ label: 'Platform' }, { label: 'System configuration' }]}
    >
      <SystemConfigEditor
          settings={settings}
          branding={branding}
          assets={assets}
          history={history}
          currentUserId={userId}
          canManageSettings={can('system.settings.manage')}
          canManageBranding={can('branding.manage')}
          error={error}
          settingsNote={settingsNote}
          saved={saved}
          savedKey={savedKey}
          hostBrands={hostBrands}
          initialTab={initialTab}
        />
    </ClearAdminShell>
  );
}
