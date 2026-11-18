import { redirect } from 'next/navigation';
import {
  AdminShell,
  Badge,
  Button,
  Card,
  ErrorState,
  PageHeader,
  TextField,
} from '@affluxa/ui';
import {
  DEFAULT_BRANDING_THEME,
  DEFAULT_SYSTEM_SETTINGS,
  SYSTEM_THEME_MODES,
  type BrandingThemeColors,
  type SystemSettings,
} from '@affluxa/shared';
import { signOut } from '@/app/auth/actions';
import { requirePermission } from '@/lib/auth/authorize';
import { getBrandingTheme } from '@/lib/system/branding-admin';
import { formatFooterLinks } from '@/lib/system/footer-links';
import { getSystemSettings } from '@/lib/system/settings-service';
import { ConfirmSubmitButton } from '@/components/confirm-submit-button';
import { saveBrandingThemeAction, saveSystemSettingsAction } from './actions';

const COLOR_FIELDS: Array<{ key: keyof BrandingThemeColors; label: string }> = [
  { key: 'primary_color', label: 'Primary' },
  { key: 'secondary_color', label: 'Secondary' },
  { key: 'accent_color', label: 'Accent' },
  { key: 'background_color', label: 'Background' },
  { key: 'text_color', label: 'Text' },
  { key: 'sidebar_color', label: 'Sidebar' },
  { key: 'button_color', label: 'Button' },
  { key: 'link_color', label: 'Link' },
];

const SAVED_MESSAGE: Record<string, string> = {
  settings: 'System settings saved.',
  'branding-draft': 'Branding draft saved.',
  'branding-published': 'Branding theme published.',
  'branding-reset': 'Branding theme reset to defaults.',
};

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
  const branding = await getBrandingTheme();
  const saved = params.saved ? SAVED_MESSAGE[params.saved] : undefined;
  const userName = profile.display_name || profile.email || profile.id;

  return (
    <SystemConfigurationScreen
      userName={userName}
      role={profile.role}
      settings={settings}
      branding={branding}
      error={params.error}
      settingsNote={settingsNote}
      saved={saved}
    />
  );
}

export function SystemConfigurationScreen({
  userName,
  role,
  settings,
  branding,
  error,
  settingsNote,
  saved,
}: {
  userName: string;
  role: string;
  settings: SystemSettings;
  branding: { colors: BrandingThemeColors; status: string };
  error?: string;
  settingsNote: string | null;
  saved?: string;
}) {
  return (
    <AdminShell
      activeHref="/system"
      user={{ name: userName, detail: role }}
      topbar="System configuration"
      topbarActions={
        <form action={signOut}>
          <Button type="submit" variant="secondary" size="sm">
            Sign out
          </Button>
        </form>
      }
    >
      <PageHeader
        eyebrow="Platform"
        title="System configuration"
        description="Name, support contacts, locale, maintenance mode, and brand colors. Changes are audited."
      />

      {error ? <ErrorState title="Could not save" detail={error} /> : null}
      {settingsNote ? <ErrorState title="Using default settings" detail={settingsNote} /> : null}
      {saved ? (
        <p role="status">
          <Badge tone="success">{saved}</Badge>
        </p>
      ) : null}

      <form action={saveSystemSettingsAction} className="afx-section">
        <Card
          title="Identity and contacts"
          description="Shown in the admin shell, emails, and the public footer."
        >
          <div className="afx-section-grid">
            <TextField label="System name" name="system_name" defaultValue={settings.system_name} required />
            <TextField label="Tagline" name="tagline" defaultValue={settings.tagline} />
            <TextField
              label="Support email"
              name="support_email"
              type="email"
              defaultValue={settings.support_email ?? ''}
            />
            <TextField label="Support phone" name="support_phone" defaultValue={settings.support_phone ?? ''} />
            <TextField label="Website" name="website_url" defaultValue={settings.website_url ?? ''} />
            <TextField label="Copyright" name="copyright_text" defaultValue={settings.copyright_text} />
          </div>
          <label className="afx-field" style={{ marginTop: '1rem' }}>
            <span className="afx-field-label">Description</span>
            <textarea
              className="afx-input"
              name="description"
              rows={3}
              defaultValue={settings.description}
            />
          </label>
        </Card>

        <Card
          title="Locale"
          description="Reporting timezone, currency, and display formats."
          className="afx-section"
        >
          <div className="afx-section-grid">
            <TextField label="Timezone" name="timezone" defaultValue={settings.timezone} />
            <TextField label="Currency" name="currency" defaultValue={settings.currency} maxLength={3} />
            <TextField label="Date format" name="date_format" defaultValue={settings.date_format} />
            <TextField label="Number format" name="number_format" defaultValue={settings.number_format} />
            <TextField label="Language" name="language" defaultValue={settings.language} />
            <label className="afx-field">
              <span className="afx-field-label">Theme mode</span>
              <select className="afx-input" name="theme_mode" defaultValue={settings.theme_mode}>
                {SYSTEM_THEME_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Card>

        <Card
          title="Footer links"
          description='One link per line: Label https://example.com. Only https URLs are accepted.'
          className="afx-section"
        >
          <label className="afx-field">
            <span className="afx-field-label">Links</span>
            <textarea
              className="afx-input"
              name="footer_links"
              rows={4}
              defaultValue={formatFooterLinks(settings.footer_links)}
            />
          </label>
        </Card>

        <Card title="Maintenance" className="afx-section">
          <label className="afx-field" style={{ gridTemplateColumns: 'auto 1fr', alignItems: 'center' }}>
            <input
              type="checkbox"
              name="maintenance_mode"
              defaultChecked={settings.maintenance_mode}
            />
            <span className="afx-field-label">Maintenance mode</span>
            <span className="afx-field-desc" style={{ gridColumn: '2' }}>
              Operators can still sign in. Use this when the platform should show as under maintenance.
            </span>
          </label>
          <div style={{ marginTop: '1rem' }}>
            <Button type="submit">Save settings</Button>
          </div>
        </Card>
      </form>

      <form action={saveBrandingThemeAction}>
        <Card
          title="Brand colors"
          description={`Current status: ${branding.status}. Publish makes these colors the live theme. Enter #RRGGBB values.`}
          className="afx-section"
        >
          <div className="afx-section-grid">
            {COLOR_FIELDS.map((field) => (
              <TextField
                key={field.key}
                label={field.label}
                name={field.key}
                defaultValue={branding.colors[field.key]}
                description={DEFAULT_BRANDING_THEME[field.key]}
              />
            ))}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '1rem' }}>
            <Button type="submit" name="action" value="save" variant="secondary">
              Save draft
            </Button>
            <Button type="submit" name="action" value="publish">
              Publish
            </Button>
            <ConfirmSubmitButton
              name="action"
              value="reset"
              variant="danger"
              message="Reset brand colors to the AFFLUXA defaults?"
            >
              Reset
            </ConfirmSubmitButton>
          </div>
        </Card>
      </form>
    </AdminShell>
  );
}
