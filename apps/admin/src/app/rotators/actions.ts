'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createRotator,
  setRotatorStatus,
  updateRotator,
  upsertDestination,
} from '@/lib/rotators/rotator-service';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export async function createRotatorAction(formData: FormData) {
  const profile = await requirePermission('rotators.manage');
  const result = await createRotator(
    {
      name: formString(formData, 'name'),
      slug: formString(formData, 'slug'),
      status: formString(formData, 'status') || 'draft',
      timezone: formString(formData, 'timezone') || 'UTC',
      notes: formString(formData, 'notes'),
      campaign_ids: formString(formData, 'campaign_ids')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    },
    profile.id,
  );
  if (!result.ok) {
    redirect(`/rotators/new?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/rotators/${result.value.id}`);
}

export async function updateRotatorAction(formData: FormData) {
  const profile = await requirePermission('rotators.manage');
  const id = formString(formData, 'id');
  const result = await updateRotator(
    id,
    {
      name: formString(formData, 'name'),
      slug: formString(formData, 'slug'),
      status: formString(formData, 'status') || 'draft',
      timezone: formString(formData, 'timezone') || 'UTC',
      notes: formString(formData, 'notes'),
      campaign_ids: formString(formData, 'campaign_ids')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    },
    profile.id,
  );
  if (!result.ok) {
    redirect(`/rotators/${id}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/rotators/${id}?saved=1`);
}

export async function setRotatorStatusAction(formData: FormData) {
  const profile = await requirePermission('rotators.manage');
  const id = formString(formData, 'id');
  const status = formString(formData, 'status');
  const result = await setRotatorStatus(id, status, profile.id);
  if (!result.ok) {
    redirect(`/rotators/${id}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/rotators/${id}?saved=1`);
}

export async function createDestinationAction(formData: FormData) {
  const profile = await requirePermission('rotators.manage');
  const rotatorId = formString(formData, 'rotator_id');
  const dailyCapRaw = formString(formData, 'daily_cap');
  const result = await upsertDestination(
    {
      rotator_id: rotatorId,
      landing_page_id: formString(formData, 'landing_page_id'),
      label: formString(formData, 'label'),
      weight: Number(formString(formData, 'weight') || '1'),
      daily_cap: dailyCapRaw ? Number(dailyCapRaw) : null,
      status: formString(formData, 'status') || 'active',
      is_fallback: formString(formData, 'is_fallback') === '1',
      sort_order: Number(formString(formData, 'sort_order') || '0'),
      destination_url: formString(formData, 'destination_url'),
    },
    profile.id,
  );
  if (!result.ok) {
    redirect(`/rotators/${rotatorId}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/rotators/${rotatorId}?saved=1`);
}
