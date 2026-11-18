import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_BRANDING_THEME, DEFAULT_SYSTEM_SETTINGS } from '@affluxa/shared';
import { SystemConfigurationScreen } from './page';

describe('system configuration screen', () => {
  it('renders the settings form instead of an empty route', () => {
    const html = renderToStaticMarkup(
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
      }),
    );

    expect(html).toContain('System configuration');
    expect(html).toContain('name="system_name"');
    expect(html).toContain('value="AFFLUXA"');
    expect(html).toContain('ops@example.com');
    expect(html).toContain('Help https://example.com/help');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('href="/system"');
    expect(html).toContain('Publish');
  });
});
