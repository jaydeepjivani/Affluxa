import { describe, expect, it } from 'vitest';
import { DEFAULT_SYSTEM_SETTINGS, validateSystemSettings } from './system-settings';

describe('system settings validation', () => {
  it('accepts defaults and rejects blank names / bad currency', () => {
    expect(validateSystemSettings(DEFAULT_SYSTEM_SETTINGS).ok).toBe(true);
    expect(validateSystemSettings({ ...DEFAULT_SYSTEM_SETTINGS, system_name: ' ' }).ok).toBe(
      false,
    );
    expect(validateSystemSettings({ ...DEFAULT_SYSTEM_SETTINGS, currency: 'US' }).ok).toBe(
      false,
    );
  });

  it('requires https footer links', () => {
    const result = validateSystemSettings({
      ...DEFAULT_SYSTEM_SETTINGS,
      footer_links: [{ label: 'Docs', href: 'http://example.com' }],
    });
    expect(result.ok).toBe(false);
  });
});
