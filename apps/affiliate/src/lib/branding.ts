import {
  DEFAULT_BRANDING_THEME,
  themeToCssVariables,
  type BrandingThemeColors,
} from '@affluxa/shared';

/** Affiliate apps consume published theme variables only (no admin draft leakage required). */
export function resolveAffiliateTheme(
  theme: BrandingThemeColors | null | undefined,
): Record<string, string> {
  return themeToCssVariables(theme ?? DEFAULT_BRANDING_THEME);
}
