'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import {
  generateInvoices,
  getAdminInvoice,
  hydrateInvoicesFromDatabase,
  previewInvoiceGeneration,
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

export type GeneratePreviewRow = {
  affiliate_id: string;
  event_count: number;
  gross_amount: number;
  currency: string;
  existing_invoice_status: string | null;
};

/** Read-only preview of what Generate would do (same input as generateInvoicesAction). */
export async function previewInvoicesAction(input: {
  year: number;
  month: number;
  timezone: string;
  currency: string;
  affiliate_ids?: string[];
  force_regenerate: boolean;
}): Promise<{ ok: true; rows: GeneratePreviewRow[] } | { ok: false; error: string }> {
  await requirePermission('invoices.manage');
  // Same existing-invoice view as generateInvoices, so duplicates / regenerations match.
  await hydrateInvoicesFromDatabase();
  const result = await previewInvoiceGeneration(input);
  if (!result.ok) return { ok: false, error: result.error };
  return {
    ok: true,
    rows: result.value.map((row) => ({
      affiliate_id: row.affiliate_id,
      event_count: row.event_count,
      gross_amount: row.gross_amount,
      currency: row.currency,
      existing_invoice_status: row.existing_invoice_status,
    })),
  };
}

/**
 * Apply one payment update to several invoices (same fields as updatePaymentAction,
 * with invoice_ids repeated). Each invoice goes through updateInvoicePayment; rows the
 * server refuses are skipped and reported.
 */
export async function batchUpdatePaymentsAction(formData: FormData) {
  const profile = await requirePermission('invoices.manage');
  const ids = formData.getAll('invoice_ids').map(String).filter(Boolean);
  const input = {
    payment_status: String(formData.get('payment_status') || ''),
    payment_date: String(formData.get('payment_date') || '') || null,
    payment_reference: String(formData.get('payment_reference') || '') || null,
    note: String(formData.get('note') || '') || null,
  };
  let updated = 0;
  const errors: string[] = [];
  for (const id of ids) {
    // Blank batch fields keep each invoice's own date / reference instead of clearing them.
    let own: { payment_date: string | null; payment_reference: string | null } = { payment_date: null, payment_reference: null };
    if (!input.payment_date || !input.payment_reference) {
      const current = await getAdminInvoice(id);
      if (current.ok) {
        own = { payment_date: current.value.invoice.payment_date, payment_reference: current.value.invoice.payment_reference ?? null };
      }
    }
    const result = await updateInvoicePayment(id, profile.id, {
      ...input,
      payment_date: input.payment_date ?? own.payment_date,
      payment_reference: input.payment_reference ?? own.payment_reference,
    });
    if (result.ok) updated += 1;
    else errors.push(result.error);
  }
  revalidatePath('/payments');
  revalidatePath('/invoices');
  if (!updated) {
    redirect(`/payments?error=${encodeURIComponent(errors[0] ?? 'Select at least one payment.')}`);
  }
  const skipped = errors.length ? `&skipped=${errors.length}&skip_reason=${encodeURIComponent(errors[0])}` : '';
  redirect(`/payments?updated=${updated}${skipped}`);
}

/** Payment history for one invoice (read-only, for the payments drawer). */
export async function loadPaymentHistoryAction(
  invoiceId: string,
): Promise<{ ok: true; items: Array<{ id: string; created_at: string; from: string | null; to: string; date: string | null; reference: string | null; note: string | null }> } | { ok: false }> {
  await requirePermission('invoices.manage');
  const result = await getAdminInvoice(invoiceId);
  if (!result.ok) return { ok: false };
  return {
    ok: true,
    items: result.value.payment_history.map((row) => ({
      id: row.id,
      created_at: row.created_at,
      from: row.from_status,
      to: row.to_status,
      date: row.payment_date,
      reference: row.payment_reference,
      note: row.note,
    })),
  };
}
