import {
  DEFAULT_BRANDING_THEME,
  validateBrandingTheme,
  type BrandingThemeColors,
} from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';

export type BrandingThemeView = {
  colors: BrandingThemeColors;
  status: string;
};

export async function getBrandingTheme(): Promise<BrandingThemeView> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from('branding_theme')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    if (!data) return { colors: DEFAULT_BRANDING_THEME, status: 'draft' };
    const parsed = validateBrandingTheme(data);
    return {
      colors: parsed.ok ? parsed.value : DEFAULT_BRANDING_THEME,
      status: typeof data.status === 'string' ? data.status : 'draft',
    };
  } catch {
    return { colors: DEFAULT_BRANDING_THEME, status: 'draft' };
  }
}
