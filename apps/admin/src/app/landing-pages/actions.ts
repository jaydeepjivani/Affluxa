'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createLandingPage,
  updateLandingPage,
} from '@/lib/landing-pages/landing-page-service';
import { landingPagePayloadFromForm } from '@/lib/landing-pages/landing-page-payload';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export async function createLandingPageAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const result = await createLandingPage(landingPagePayloadFromForm(formData), profile.id);
  if (!result.ok) {
    redirect(`/landing-pages/new?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/landing-pages/${result.value.id}`);
}

export async function updateLandingPageAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const id = formString(formData, 'id');
  const result = await updateLandingPage(id, landingPagePayloadFromForm(formData), profile.id);
  if (!result.ok) {
    redirect(`/landing-pages/${id}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/landing-pages/${id}?saved=1`);
}
