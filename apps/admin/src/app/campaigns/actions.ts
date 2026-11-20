'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createCampaign,
  setCampaignStatus,
  updateCampaign,
} from '@/lib/campaigns/campaign-service';
import { campaignPayloadFromForm } from '@/lib/campaigns/campaign-payload';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export async function createCampaignAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const result = await createCampaign(campaignPayloadFromForm(formData), profile.id);
  if (!result.ok) {
    redirect(`/campaigns/new?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/campaigns/${result.value.id}`);
}

export async function updateCampaignAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const id = formString(formData, 'id');
  const result = await updateCampaign(id, campaignPayloadFromForm(formData), profile.id);
  if (!result.ok) {
    redirect(`/campaigns/${id}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/campaigns/${id}?saved=1`);
}

export async function setCampaignStatusAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const id = formString(formData, 'id');
  const status = formString(formData, 'status');
  const result = await setCampaignStatus(id, status, profile.id);
  if (!result.ok) {
    redirect(`/campaigns/${id}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/campaigns/${id}?saved=1`);
}
