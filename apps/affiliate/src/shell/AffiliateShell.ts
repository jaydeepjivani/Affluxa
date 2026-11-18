import { AFFILIATE_APP_NAV } from '../navigation/routes';

export type AffiliateShellModel = {
  brand: string;
  tagline: string;
  activePath: string;
  nav: ReadonlyArray<{ href: string; label: string; active: boolean }>;
  accessibility: {
    navLandmark: 'navigation';
    mainLandmark: 'main';
  };
};

/**
 * Expo-ready shell model. UI frameworks (RN/Expo Router) consume this contract.
 */
export function buildAffiliateShell(input: {
  brand?: string;
  tagline?: string;
  activePath: string;
}): AffiliateShellModel {
  const activePath = input.activePath.split('?')[0] || '/dashboard';
  return {
    brand: input.brand ?? 'AFFLUXA',
    tagline: input.tagline ?? 'Affiliate portal',
    activePath,
    nav: AFFILIATE_APP_NAV.map((item) => ({
      href: item.href,
      label: item.label,
      active: activePath === item.href || activePath.startsWith(`${item.href}/`),
    })),
    accessibility: {
      navLandmark: 'navigation',
      mainLandmark: 'main',
    },
  };
}

export function affiliateShellHasLeadsNav(shell: AffiliateShellModel): boolean {
  return shell.nav.some(
    (item) => /lead/i.test(item.href) || /lead/i.test(item.label),
  );
}
