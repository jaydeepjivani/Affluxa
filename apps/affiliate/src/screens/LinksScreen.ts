import type { AffiliateOwnLinks } from '@affluxa/shared';
import { TRACKING_MACRO_GUIDANCE } from '@affluxa/shared';
import type { AffiliateApiClient } from '../api/client';

export type LinksScreenModel = {
  title: 'Links';
  description: string;
  links: AffiliateOwnLinks | null;
  macroGuidance: readonly string[];
  error: string | null;
};

export const linksCopy = {
  title: 'Links',
  description:
    'Your assigned campaign and rotator links. Rotator admin configuration is not exposed.',
  copyAction: 'Copy link',
  shareAction: 'Share',
} as const;

export async function loadLinksScreen(
  api: AffiliateApiClient,
): Promise<LinksScreenModel> {
  const result = await api.getLinks();
  if (!result.ok) {
    return {
      title: 'Links',
      description: linksCopy.description,
      links: null,
      macroGuidance: TRACKING_MACRO_GUIDANCE,
      error: result.error,
    };
  }
  return {
    title: 'Links',
    description: linksCopy.description,
    links: result.data as AffiliateOwnLinks,
    macroGuidance: TRACKING_MACRO_GUIDANCE,
    error: null,
  };
}
