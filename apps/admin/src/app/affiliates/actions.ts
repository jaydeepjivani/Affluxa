'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createAffiliate,
  inviteAffiliateUser,
  requestAffiliatePasswordReset,
  setAffiliateStatus,
  setAffiliateUserPassword,
  updateAffiliate,
} from '@/lib/affiliates/affiliate-service';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export async function createAffiliateAction(formData: FormData) {
  const profile = await requirePermission('affiliates.manage');
  const payload = {
    name: formString(formData, 'name'),
    legal_name: formString(formData, 'legal_name') || null,
    company_email: formString(formData, 'company_email') || null,
    company_address: formString(formData, 'company_address') || null,
    primary_contact_name: formString(formData, 'primary_contact_name') || null,
    status: formString(formData, 'status') || 'active',
    external_affiliate_id: formString(formData, 'external_affiliate_id') || null,
    manager_id: formString(formData, 'manager_id') || null,
    hostname: formString(formData, 'hostname') || null,
    internal_notes: formString(formData, 'internal_notes'),
    password: formString(formData, 'password'),
    password_confirm: formString(formData, 'password_confirm'),
  };
  const result = await createAffiliate(payload, profile.id);
  if (!result.ok) {
    redirect(`/affiliates/new?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/affiliates/${result.value.id}`);
}

export async function updateAffiliateAction(formData: FormData) {
  const profile = await requirePermission('affiliates.manage');
  const id = formString(formData, 'id');
  const payload = {
    name: formString(formData, 'name'),
    legal_name: formString(formData, 'legal_name') || null,
    company_email: formString(formData, 'company_email') || null,
    company_address: formString(formData, 'company_address') || null,
    primary_contact_name: formString(formData, 'primary_contact_name') || null,
    status: formString(formData, 'status') || 'active',
    external_affiliate_id: formString(formData, 'external_affiliate_id') || null,
    manager_id: formString(formData, 'manager_id') || null,
    hostname: formString(formData, 'hostname') || null,
    internal_notes: formString(formData, 'internal_notes'),
  };
  const result = await updateAffiliate(id, payload, profile.id);
  if (!result.ok) {
    redirect(`/affiliates/${id}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/affiliates/${id}?saved=1`);
}

export async function setAffiliateStatusAction(formData: FormData) {
  const profile = await requirePermission('affiliates.manage');
  const id = formString(formData, 'id');
  const status = formString(formData, 'status');
  const result = await setAffiliateStatus(id, status, profile.id);
  if (!result.ok) {
    redirect(`/affiliates/${id}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/affiliates/${id}?saved=1`);
}

export async function inviteAffiliateAction(formData: FormData) {
  const profile = await requirePermission('affiliates.manage');
  const id = formString(formData, 'id');
  const result = await inviteAffiliateUser(
    id,
    {
      email: formString(formData, 'email'),
      display_name: formString(formData, 'display_name') || null,
    },
    profile.id,
  );
  if (!result.ok) {
    redirect(`/affiliates/${id}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/affiliates/${id}?invited=1`);
}

export async function setAffiliatePasswordAction(formData: FormData) {
  const profile = await requirePermission('affiliates.manage');
  const id = formString(formData, 'id');
  const result = await setAffiliateUserPassword(
    id,
    formString(formData, 'user_id'),
    {
      password: formString(formData, 'password'),
      password_confirm: formString(formData, 'password_confirm'),
    },
    profile.id,
  );
  if (!result.ok) {
    redirect(`/affiliates/${id}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/affiliates/${id}?password=1`);
}

export async function resetAffiliatePasswordAction(formData: FormData) {
  const profile = await requirePermission('affiliates.manage');
  const id = formString(formData, 'id');
  const userId = formString(formData, 'user_id');
  const result = await requestAffiliatePasswordReset(id, userId, profile.id);
  if (!result.ok) {
    redirect(`/affiliates/${id}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/affiliates/${id}?reset=1`);
}
