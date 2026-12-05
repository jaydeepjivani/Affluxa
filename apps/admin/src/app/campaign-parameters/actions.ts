'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createMapping,
  createProfile,
} from '@/lib/campaign-parameters/parameter-service';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export async function createProfileAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const result = await createProfile(
    {
      campaign_id: formString(formData, 'campaign_id'),
      name: formString(formData, 'name'),
      status: formString(formData, 'status') || 'draft',
      description: formString(formData, 'description'),
      source_profile_id: formString(formData, 'source_profile_id'),
    },
    profile.id,
  );
  if (!result.ok) {
    redirect(
      `/campaign-parameters/new?error=${encodeURIComponent(result.error)}`,
    );
  }
  redirect(`/campaign-parameters?profile_id=${result.value.id}&saved=1`);
}

export async function createMappingAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const profileId = formString(formData, 'profile_id');
  const result = await createMapping(
    {
      profile_id: profileId,
      landing_page_id: formString(formData, 'landing_page_id') || null,
      source_key: formString(formData, 'source_key'),
      destination_param: formString(formData, 'destination_param'),
      macro_template: formString(formData, 'macro_template') || null,
      is_required: formData.get('is_required') === 'on',
      sort_order: formString(formData, 'sort_order') || '0',
    },
    profile.id,
  );
  if (!result.ok) {
    redirect(
      `/campaign-parameters?profile_id=${encodeURIComponent(profileId)}&error=${encodeURIComponent(result.error)}`,
    );
  }
  redirect(`/campaign-parameters?profile_id=${profileId}&saved=1`);
}
