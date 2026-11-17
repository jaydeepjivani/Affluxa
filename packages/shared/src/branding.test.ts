import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BRANDING_THEME,
  themeToCssVariables,
  validateAssetUpload,
  validateBrandingTheme,
} from './branding';

describe('branding theme engine', () => {
  it('validates hex colors and emits CSS variables', () => {
    const ok = validateBrandingTheme(DEFAULT_BRANDING_THEME);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(themeToCssVariables(ok.value)['--brand-primary']).toBe('#2F6B4F');
    }
    expect(validateBrandingTheme({ ...DEFAULT_BRANDING_THEME, primary_color: 'green' }).ok).toBe(
      false,
    );
  });

  it('enforces asset type/size private upload rules', () => {
    expect(
      validateAssetUpload({
        asset_key: 'favicon',
        content_type: 'image/png',
        byte_size: 1024,
      }).ok,
    ).toBe(true);
    expect(
      validateAssetUpload({
        asset_key: 'favicon',
        content_type: 'application/pdf',
        byte_size: 1024,
      }).ok,
    ).toBe(false);
    expect(
      validateAssetUpload({
        asset_key: 'logo_login',
        content_type: 'image/png',
        byte_size: 6 * 1024 * 1024,
      }).ok,
    ).toBe(false);
  });
});
