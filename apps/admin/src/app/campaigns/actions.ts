'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createCampaign,
  setCampaignStatus,
  updateCampaign,
} from '@/lib/campaigns/campaign-service';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

function formPayload(formData: FormData) {
  return {
    name: formString(formData, 'name'),
    vertical: formString(formData, 'vertical') || null,
    category: formString(formData, 'category') || null,
    status: formString(formData, 'status') || 'draft',
    payout_amount: formString(formData, 'payout_amount') || null,
    payout_currency: formString(formData, 'payout_currency') || 'USD',
    payout_model: formString(formData, 'payout_model') || 'CPL',
    daily_cap: formString(formData, 'daily_cap') || null,
    total_cap: formString(formData, 'total_cap') || null,
    allowed_regions: formString(formData, 'allowed_regions'),
    external_campaign_id: formString(formData, 'external_campaign_id') || null,
    availability_notes: formString(formData, 'availability_notes'),
    starts_at: formString(formData, 'starts_at') || null,
    ends_at: formString(formData, 'ends_at') || null,
  };
}

export async function createCampaignAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const result = await createCampaign(formPayload(formData), profile.id);
  if (!result.ok) {
    redirect(`/campaigns/new?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/campaigns/${result.value.id}`);
}

export async function updateCampaignAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const id = formString(formData, 'id');
  const result = await updateCampaign(id, formPayload(formData), profile.id);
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
