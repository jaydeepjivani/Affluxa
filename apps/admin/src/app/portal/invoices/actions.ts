'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requirePortalAction } from '@/lib/affiliate-portal/portal-action-auth';
import { uploadAffiliateInvoiceDocument } from '@/lib/affiliate-portal/portal-service';

function back(invoiceId: string, query: string): string {
  const invoice = invoiceId ? `invoice=${encodeURIComponent(invoiceId)}&` : '';
  return `/portal/invoices?${invoice}${query}`;
}

/**
 * Same as POST /api/affiliate/invoices: affiliate.invoices.upload, then
 * uploadAffiliateInvoiceDocument(affiliate_id, actor id, { invoice_id, filename,
 * content_type, byte_size }). Only the document's metadata is posted (the form sends no
 * file bytes), exactly like the API's JSON body; the service validates and assigns the
 * storage path.
 */
export async function uploadInvoiceDocumentAction(formData: FormData) {
  const invoice_id = String(formData.get('invoice_id') ?? '');
  const profile = await requirePortalAction('affiliate.invoices.upload', '/portal/invoices', (message) =>
    back(invoice_id, `error=${encodeURIComponent(message)}`),
  );
  const body = {
    invoice_id,
    filename: String(formData.get('filename') ?? ''),
    content_type: String(formData.get('content_type') ?? ''),
    byte_size: Number(formData.get('byte_size')),
  };
  const result = await uploadAffiliateInvoiceDocument(profile.affiliate_id, profile.id, body);
  if (!result.ok) {
    redirect(back(invoice_id, `error=${encodeURIComponent(result.error)}`));
  }
  revalidatePath('/portal/invoices');
  redirect(back(invoice_id, 'uploaded=1'));
}
