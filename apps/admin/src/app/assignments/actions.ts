'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import {
  setAssignmentStatus,
  upsertAssignment,
} from '@/lib/affiliate-campaigns/assignment-service';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export async function upsertAssignmentAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const payload = {
    affiliate_id: formString(formData, 'affiliate_id'),
    campaign_id: formString(formData, 'campaign_id'),
    status: formString(formData, 'status') || 'active',
    payout_amount: formString(formData, 'payout_amount') || null,
    payout_currency: formString(formData, 'payout_currency') || null,
    payout_model: formString(formData, 'payout_model') || null,
    permissions: formString(formData, 'permissions') || '{}',
    notes: formString(formData, 'notes'),
  };
  const result = await upsertAssignment(payload, profile.id);
  if (!result.ok) {
    redirect(`/assignments/new?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/assignments?saved=1`);
}

export async function setAssignmentStatusAction(formData: FormData) {
  const profile = await requirePermission('campaigns.manage');
  const id = formString(formData, 'id');
  const status = formString(formData, 'status');
  const result = await setAssignmentStatus(id, status, profile.id);
  if (!result.ok) {
    redirect(`/assignments?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/assignments?saved=1`);
}
