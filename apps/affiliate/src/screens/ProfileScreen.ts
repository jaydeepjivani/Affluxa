import type { AffiliateProfileView } from '@affluxa/shared';
import type { AffiliateApiClient } from '../api/client';

export type ProfileScreenModel = {
  title: 'Profile';
  description: string;
  profile: AffiliateProfileView | null;
  error: string | null;
  readOnlyFields: string[];
};

export const profileCopy = {
  title: 'Profile',
  description:
    'Update display name and password. Company name, email and address are read-only.',
} as const;

export async function loadProfileScreen(
  api: AffiliateApiClient,
): Promise<ProfileScreenModel> {
  const result = await api.getProfile();
  if (!result.ok) {
    return {
      title: 'Profile',
      description: profileCopy.description,
      profile: null,
      error: result.error,
      readOnlyFields: [],
    };
  }
  const profile = result.data as AffiliateProfileView;
  return {
    title: 'Profile',
    description: profileCopy.description,
    profile,
    error: null,
    readOnlyFields: [...profile.read_only],
  };
}
