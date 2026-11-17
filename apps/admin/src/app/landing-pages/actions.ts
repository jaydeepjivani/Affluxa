'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createLandingPage,
  updateLandingPage,
} from '@/lib/landing-pages/landing-page-service';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

function formPayload(formData: FormData) {
  return {
    campaign_id: formString(formData, 'campaign_id'),
    label: formString(formData, 'label'),
    destination_url: formString(formData, 'destination_url'),
    status: formString(formData, 'status') || 'draft',
    labels: formString(formData, 'labels'),
    health_status: formString(formData, 'health_status') || 'unknown',
    health_checked_at: formString(formData, 'health_checked_at') || null,
    health_notes: formString(formData, 'health_notes'),
    external_landing_page_id:
      formString(formData, 'external_landing_page_id') || null,
  };
}

export async function createLandingPageAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const result = await createLandingPage(formPayload(formData), profile.id);
  if (!result.ok) {
    redirect(`/landing-pages/new?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/landing-pages/${result.value.id}`);
}

export async function updateLandingPageAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const id = formString(formData, 'id');
  const result = await updateLandingPage(id, formPayload(formData), profile.id);
  if (!result.ok) {
    redirect(`/landing-pages/${id}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/landing-pages/${id}?saved=1`);
}
