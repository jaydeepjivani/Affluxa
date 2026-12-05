import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_BRANDING_THEME, DEFAULT_SYSTEM_SETTINGS } from '@affluxa/shared';
import { SystemConfigurationScreen } from './page';

function render(overrides: Partial<Parameters<typeof SystemConfigurationScreen>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(SystemConfigurationScreen, {
      userName: 'Ada Lovelace',
      role: 'admin',
      settings: {
        ...DEFAULT_SYSTEM_SETTINGS,
        support_email: 'ops@example.com',
        footer_links: [{ label: 'Help', href: 'https://example.com/help' }],
      },
      branding: { colors: DEFAULT_BRANDING_THEME, status: 'draft' },
      settingsNote: null,
      ...overrides,
    }),
  );
}

describe('system configuration screen', () => {
  it('renders the settings form instead of an empty route', () => {
    const html = render();

    expect(html).toContain('System configuration');
    expect(html).toContain('name="system_name"');
    expect(html).toContain('value="AFFLUXA"');
    expect(html).toContain('ops@example.com');
    expect(html).toContain('Help https://example.com/help');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('href="/system"');
    expect(html).toContain('Publish');
    expect(html).toContain('leads.adafftech.com');
    expect(html).toContain('crm.adtekneka.com');
    expect(html).toContain('Adafftech');
    expect(html).toContain('Adtekneka');
  });

  it('keeps every settings and branding field name the server actions read', () => {
    const html = render();
    for (const name of [
      'system_name', 'tagline', 'description', 'support_email', 'support_phone', 'website_url',
      'copyright_text', 'footer_links', 'timezone', 'currency', 'date_format', 'number_format',
      'language', 'theme_mode', 'maintenance_mode',
      ...Object.keys(DEFAULT_BRANDING_THEME),
    ]) {
      expect(html).toContain(`name="${name}"`);
    }
    for (const action of ['save', 'publish', 'reset']) {
      expect(html).toMatch(new RegExp(`<button type="submit" value="${action}"[^>]*name="action"`));
    }
    expect(html).not.toContain('View only');
  });

  it('shows save feedback, errors and history', () => {
    expect(render({ saved: 'System settings saved.', savedKey: 'settings' })).toContain('System settings saved.');
    expect(render({ error: 'currency must be a 3-letter code.' })).toContain('currency must be a 3-letter code.');
    const html = render({
      history: [
        {
          id: 'a1',
          action: 'system_settings.update',
          resource_type: 'system_settings',
          resource_id: '1',
          actor_id: 'user-1',
          metadata: { keys: ['timezone', 'currency'] },
          created_at: '2026-11-12T09:20:00.000Z',
        },
      ],
      userId: 'user-1',
    });
    expect(html).toContain('system_settings.update');
    expect(html).toContain('Timezone: — → updated');
    expect(html).toContain('Currency: — → updated');
    expect(html).toContain('aria-label="From"');
    expect(html).toContain('Details for system_settings.update');
  });

  it('is view only for roles without manage permissions', () => {
    const html = render({ role: 'affiliate' });
    expect(html).toContain('View only');
    expect(html).toContain('system.settings.manage');
    expect(html).toContain('branding.manage');
  });
});
