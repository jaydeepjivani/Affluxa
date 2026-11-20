'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createPostbackConfig,
  dispatchPostback,
} from '@/lib/postbacks/postback-service';
import type { PostbackEvent } from '@affluxa/shared';
import { postbackPayloadFromForm } from '@/lib/postbacks/postback-payload';

export async function createPostbackAction(formData: FormData) {
  let profile;
  try {
    profile = await requirePermission('leads.manage');
  } catch {
    redirect('/login');
  }

  const result = await createPostbackConfig(
    postbackPayloadFromForm(formData),
    profile.id,
  );

  if (!result.ok) {
    redirect(`/postbacks/new?error=${encodeURIComponent(result.error)}`);
  }
  redirect('/postbacks?saved=1');
}

export async function dispatchPostbackAction(formData: FormData) {
  try {
    await requirePermission('leads.manage');
  } catch {
    redirect('/login');
  }

  const result = await dispatchPostback({
    postback_config_id: String(formData.get('postback_config_id') ?? ''),
    event_type: String(formData.get('event_type') ?? '') as PostbackEvent,
    event_id: String(formData.get('event_id') ?? ''),
    external_lead_id: String(formData.get('external_lead_id') ?? '') || null,
    context: {
      click_id: String(formData.get('click_id') ?? '') || null,
      event_id: String(formData.get('event_id') ?? '') || null,
      external_lead_id: String(formData.get('external_lead_id') ?? '') || null,
      payout: formData.get('payout')
        ? Number(formData.get('payout'))
        : null,
      currency: String(formData.get('currency') ?? '') || null,
      status: String(formData.get('status') ?? '') || null,
    },
  });

  if (!result.ok) {
    redirect(`/postbacks/dispatch?error=${encodeURIComponent(result.error)}`);
  }
  redirect(
    `/postbacks/dispatch?dispatched=1&outcome=${encodeURIComponent(result.value.outcome)}`,
  );
}
