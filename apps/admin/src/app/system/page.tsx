import { redirect } from 'next/navigation';
import { AdminShell } from '@affluxa/ui';
import {
  DEFAULT_SYSTEM_SETTINGS,
  roleHasPermission,
  type AppRole,
  type BrandingThemeColors,
  type SystemSettings,
} from '@affluxa/shared';
import { signOut } from '@/app/auth/actions';
import { requirePermission } from '@/lib/auth/authorize';
import { listAuditLogs } from '@/lib/audit/audit-service';
import { getBrandingTheme } from '@/lib/system/branding-admin';
import { getSystemSettings } from '@/lib/system/settings-service';
import type { SystemAssetView, SystemHistoryEntry } from '@/lib/system/system-config-view';
import { createClient } from '@/lib/supabase/server';
import { ClearTheme, ClearThemeToggle } from '@/components/clear-theme';
import { SystemConfigEditor } from '@/components/system-config-editor';
import styles from './system.module.css';

const SAVED_MESSAGE: Record<string, { text: string; kind: 'settings' | 'branding' }> = {
  settings: { text: 'System settings saved.', kind: 'settings' },
  'branding-draft': { text: 'Branding draft saved.', kind: 'branding' },
  'branding-published': { text: 'Branding theme published.', kind: 'branding' },
  'branding-reset': { text: 'Branding theme reset to defaults.', kind: 'branding' },
};

const HISTORY_RESOURCES = ['system_settings', 'branding_theme', 'system_assets'] as const;

async function getSystemAssets(): Promise<SystemAssetView[]> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from('system_assets')
      .select('asset_key, content_type, byte_size, updated_at');
    return (data ?? []).map((row) => ({
      asset_key: String(row.asset_key),
      content_type: String(row.content_type),
      byte_size: Number(row.byte_size) || 0,
      updated_at: row.updated_at ? String(row.updated_at) : null,
    }));
  } catch {
    return [];
  }
}

/** Recent audit entries for settings, branding and assets, newest first. */
async function getSystemHistory(): Promise<SystemHistoryEntry[]> {
  const results = await Promise.all(
    HISTORY_RESOURCES.map((resource_type) =>
      listAuditLogs({ resource_type, pageSize: '15' }).catch(() => null),
    ),
  );
  return results
    .flatMap((result) => (result && result.ok ? result.value.items : []))
    .map((item) => ({
      id: item.id,
      action: item.action,
      resource_type: item.resource_type,
      resource_id: item.resource_id,
      actor_id: item.actor_id,
      metadata: item.metadata,
      created_at: item.created_at,
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 25);
}

export default async function SystemPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  let profile;
  try {
    profile = await requirePermission('admin.access');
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
  const [branding, assets, history] = await Promise.all([
    getBrandingTheme(),
    getSystemAssets(),
    getSystemHistory(),
  ]);
  const saved = params.saved ? SAVED_MESSAGE[params.saved] : undefined;
  const userName = profile.display_name || profile.email || profile.id;

  return (
    <SystemConfigurationScreen
      userName={userName}
      userId={profile.id}
      role={profile.role}
      settings={settings}
      branding={branding}
      assets={assets}
      history={history}
      error={params.error}
      settingsNote={settingsNote}
      saved={saved?.text}
      savedKey={saved?.kind}
    />
  );
}

export function SystemConfigurationScreen({
  userName,
  userId,
  role,
  settings,
  branding,
  assets = [],
  history = [],
  error,
  settingsNote,
  saved,
  savedKey,
}: {
  userName: string;
  userId?: string;
  role: string;
  settings: SystemSettings;
  branding: { colors: BrandingThemeColors; status: string };
  assets?: SystemAssetView[];
  history?: SystemHistoryEntry[];
  error?: string;
  settingsNote: string | null;
  saved?: string;
  savedKey?: 'settings' | 'branding';
}) {
  const can = (permission: Parameters<typeof roleHasPermission>[1]) => {
    try {
      return roleHasPermission(role as AppRole, permission);
    } catch {
      return false;
    }
  };
  return (
    <ClearTheme className={styles.shell}>
      <AdminShell
        brand={settings.system_name || 'Affluxa'}
        activeHref="/system"
        user={{ name: userName, detail: role }}
        topbar={
          <span className={styles.topbarCrumb}>
            Platform<span aria-hidden="true">/</span>
            <b>System configuration</b>
          </span>
        }
        topbarActions={
          <>
            <ClearThemeToggle />
            <form action={signOut}>
              <button type="submit" className={styles.signOut}>
                Sign out
              </button>
            </form>
          </>
        }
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
        />
      </AdminShell>
    </ClearTheme>
  );
}
