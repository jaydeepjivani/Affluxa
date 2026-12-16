'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { updateLeadPayout } from '@/lib/leads/lead-service';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export async function updateLeadPayoutAction(formData: FormData) {
  const profile = await requirePermission('leads.manage');
  const id = formString(formData, 'id');
  const result = await updateLeadPayout(
    id,
    {
      payout: formString(formData, 'payout'),
      currency: formString(formData, 'currency'),
      note: formString(formData, 'note'),
    },
    profile.id,
  );
  const back = `/leads/${encodeURIComponent(id)}`;
  if (!result.ok) {
    redirect(`${back}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`${back}?saved=payout`);
}
