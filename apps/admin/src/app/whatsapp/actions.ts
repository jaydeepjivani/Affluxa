'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requirePermission } from '@/lib/auth/authorize';
import {
  runWhatsAppWorker,
  testWhatsAppConnection,
  updateWhatsAppSettings,
  upsertRule,
  upsertTemplate,
  adminSetAffiliateNotification,
} from '@/lib/whatsapp/whatsapp-service';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export async function saveWhatsAppSettingsAction(formData: FormData) {
  const profile = await requirePermission('whatsapp.manage');
  const apiToken = formString(formData, 'api_token').trim();
  const webhookSecret = formString(formData, 'webhook_secret').trim();
  const result = await updateWhatsAppSettings(
    {
      instance_id: formString(formData, 'instance_id'),
      api_url: formString(formData, 'api_url'),
      api_token: apiToken || undefined,
      webhook_secret: webhookSecret || undefined,
      is_enabled: formData.get('is_enabled') === 'on',
    },
    profile.id,
  );
  if (!result.ok) {
    redirect(`/whatsapp?error=${encodeURIComponent(result.error)}`);
  }
  revalidatePath('/whatsapp');
  redirect('/whatsapp?saved=settings');
}

export async function testWhatsAppConnectionAction(_formData?: FormData) {
  const profile = await requirePermission('whatsapp.manage');
  const result = await testWhatsAppConnection(profile.id);
  if (!result.ok) {
    redirect(`/whatsapp?error=${encodeURIComponent(result.error)}`);
  }
  revalidatePath('/whatsapp');
  redirect(
    `/whatsapp?tested=${encodeURIComponent(result.value.connection_status)}`,
  );
}

export async function createTemplateAction(formData: FormData) {
  const profile = await requirePermission('whatsapp.manage');
  const result = await upsertTemplate(
    {
      name: formString(formData, 'name'),
      event_type: formString(formData, 'event_type') || 'lead.sold',
      body: formString(formData, 'body'),
      status: formString(formData, 'status') || 'draft',
      change_note: formString(formData, 'change_note') || null,
    },
    profile.id,
  );
  if (!result.ok) {
    redirect(`/whatsapp?error=${encodeURIComponent(result.error)}`);
  }
  revalidatePath('/whatsapp');
  redirect('/whatsapp?saved=template');
}

export async function createRuleAction(formData: FormData) {
  const profile = await requirePermission('whatsapp.manage');
  const campaignRaw = formString(formData, 'campaign_ids').trim();
  const result = await upsertRule(
    {
      name: formString(formData, 'name'),
      event_type: formString(formData, 'event_type') || 'lead.sold',
      enabled: formData.get('enabled') === 'on',
      template_id: formString(formData, 'template_id'),
      campaign_ids: campaignRaw
        ? campaignRaw.split(',').map((s) => s.trim()).filter(Boolean)
        : [],
      require_verified: formData.get('require_verified') === 'on',
      require_opt_in: formData.get('require_opt_in') === 'on',
    },
    profile.id,
  );
  if (!result.ok) {
    redirect(`/whatsapp?error=${encodeURIComponent(result.error)}`);
  }
  revalidatePath('/whatsapp');
  redirect('/whatsapp?saved=rule');
}

export async function runWorkerAction(_formData?: FormData) {
  const profile = await requirePermission('whatsapp.manage');
  const result = await runWhatsAppWorker(profile.id, 20);
  if (!result.ok) {
    redirect(`/whatsapp?error=${encodeURIComponent(result.error)}`);
  }
  revalidatePath('/whatsapp');
  revalidatePath('/notification-logs');
  redirect(
    `/whatsapp?worker=${encodeURIComponent(String(result.value.processed))}`,
  );
}

export async function suspendAffiliateAction(formData: FormData) {
  const profile = await requirePermission('whatsapp.manage');
  const affiliateId = formString(formData, 'affiliate_id').trim();
  const result = await adminSetAffiliateNotification(
    affiliateId,
    {
      admin_suspended: formData.get('admin_suspended') === 'on',
      admin_suspension_reason:
        formString(formData, 'admin_suspension_reason') || null,
      verification_status: (formString(formData, 'verification_status') ||
        'unverified') as 'unverified' | 'pending' | 'verified',
    },
    profile.id,
  );
  if (!result.ok) {
    redirect(`/whatsapp?error=${encodeURIComponent(result.error)}`);
  }
  revalidatePath('/whatsapp');
  redirect('/whatsapp?saved=affiliate');
}
