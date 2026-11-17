'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import {
  generateInvoices,
  reviewInvoice,
  updateInvoicePayment,
} from '@/lib/finance/finance-service';

export async function generateInvoicesAction(formData: FormData) {
  const profile = await requirePermission('invoices.manage');
  const year = Number(formData.get('year'));
  const month = Number(formData.get('month'));
  const timezone = String(formData.get('timezone') || 'UTC');
  const currency = String(formData.get('currency') || 'USD');
  const force = formData.get('force_regenerate') === 'on';
  const affiliateRaw = String(formData.get('affiliate_ids') || '').trim();
  const affiliate_ids = affiliateRaw
    ? affiliateRaw.split(/[\s,]+/).filter(Boolean)
    : undefined;

  const result = await generateInvoices(
    { year, month, timezone, currency, affiliate_ids, force_regenerate: force },
    profile.id,
  );
  if (!result.ok) {
    redirect(`/invoices?error=${encodeURIComponent(result.error)}`);
  }
  revalidatePath('/invoices');
  revalidatePath('/payments');
  redirect(
    `/invoices?generated=${result.value.created.length}&skipped=${result.value.skipped.length}`,
  );
}

export async function reviewInvoiceAction(formData: FormData) {
  const profile = await requirePermission('invoices.manage');
  const invoiceId = String(formData.get('invoice_id') || '');
  const action = String(formData.get('action') || '') as 'approve' | 'reject';
  const rejection_reason = String(formData.get('rejection_reason') || '');
  const approvedRaw = formData.get('approved_amount');
  const notes = String(formData.get('notes') || '') || null;

  const payload: Record<string, unknown> = { action, notes };
  if (action === 'reject') payload.rejection_reason = rejection_reason;
  if (approvedRaw != null && String(approvedRaw).trim() !== '') {
    payload.approved_amount = Number(approvedRaw);
  }
  if (formData.get('allow_discrepancy') === 'on') {
    payload.allow_discrepancy = true;
    payload.discrepancy_reason = String(formData.get('discrepancy_reason') || '');
  }

  const result = await reviewInvoice(invoiceId, profile.id, payload);
  if (!result.ok) {
    redirect(
      `/invoices/${invoiceId}?error=${encodeURIComponent(result.error)}`,
    );
  }
  revalidatePath('/invoices');
  revalidatePath(`/invoices/${invoiceId}`);
  revalidatePath('/payments');
  redirect(`/invoices/${invoiceId}?reviewed=1`);
}

export async function updatePaymentAction(formData: FormData) {
  const profile = await requirePermission('invoices.manage');
  const invoiceId = String(formData.get('invoice_id') || '');
  const result = await updateInvoicePayment(invoiceId, profile.id, {
    payment_status: String(formData.get('payment_status') || ''),
    payment_date: String(formData.get('payment_date') || '') || null,
    payment_reference: String(formData.get('payment_reference') || '') || null,
    note: String(formData.get('note') || '') || null,
  });
  if (!result.ok) {
    redirect(`/payments?error=${encodeURIComponent(result.error)}`);
  }
  revalidatePath('/payments');
  revalidatePath('/invoices');
  revalidatePath(`/invoices/${invoiceId}`);
  redirect(`/payments?updated=1`);
}
