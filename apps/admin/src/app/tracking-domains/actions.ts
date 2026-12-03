'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createTrackingDomain,
  disableTrackingDomain,
  updateTrackingDomain,
  verifyTrackingDomain,
} from '@/lib/tracking-domains/domain-service';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export async function createTrackingDomainAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const result = await createTrackingDomain(
    {
      hostname: formString(formData, 'hostname'),
      label: formString(formData, 'label'),
      is_default: formData.get('is_default') === 'on',
    },
    profile.id,
  );
  if (!result.ok) redirect(`/tracking-domains/new?error=${encodeURIComponent(result.error)}`);
  redirect(`/tracking-domains/${result.value.id}`);
}

export async function updateTrackingDomainAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const id = formString(formData, 'id');
  const result = await updateTrackingDomain(
    id,
    {
      label: formString(formData, 'label'),
      is_default: formData.get('is_default') === 'on',
      cname_target: formString(formData, 'cname_target'),
    },
    profile.id,
  );
  if (!result.ok) redirect(`/tracking-domains/${id}?error=${encodeURIComponent(result.error)}`);
  redirect(`/tracking-domains/${id}?saved=1`);
}

export async function disableTrackingDomainAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const id = formString(formData, 'id');
  const result = await disableTrackingDomain(id, profile.id);
  if (!result.ok) redirect(`/tracking-domains/${id}?error=${encodeURIComponent(result.error)}`);
  redirect(`/tracking-domains/${id}?saved=1`);
}

export async function verifyTrackingDomainAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const id = formString(formData, 'id');
  const result = await verifyTrackingDomain(id, profile.id);
  if (!result.ok) redirect(`/tracking-domains/${id}?error=${encodeURIComponent(result.error)}`);
  redirect(`/tracking-domains/${id}?checked=1`);
}
