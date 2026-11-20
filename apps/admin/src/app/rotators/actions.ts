'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createRotator,
  setRotatorStatus,
  updateDestination,
  updateRotator,
  upsertDestination,
} from '@/lib/rotators/rotator-service';
import { destinationPayloadFromForm, rotatorPayloadFromForm } from '@/lib/rotators/rotator-payload';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export async function createRotatorAction(formData: FormData) {
  const profile = await requirePermission('rotators.manage');
  const result = await createRotator(
    rotatorPayloadFromForm(formData),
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
    rotatorPayloadFromForm(formData),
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
  const result = await upsertDestination(
    destinationPayloadFromForm(formData),
    profile.id,
  );
  if (!result.ok) {
    redirect(`/rotators/${rotatorId}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/rotators/${rotatorId}?saved=1`);
}

/** Edit an existing destination (same fields as create plus destination_id). */
export async function updateDestinationAction(formData: FormData) {
  const profile = await requirePermission('rotators.manage');
  const rotatorId = formString(formData, 'rotator_id');
  const destinationId = formString(formData, 'destination_id');
  const result = await updateDestination(destinationId, destinationPayloadFromForm(formData), profile.id);
  if (!result.ok) {
    redirect(`/rotators/${rotatorId}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/rotators/${rotatorId}?saved=1`);
}
