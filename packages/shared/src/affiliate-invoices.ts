/** M05.6 — Affiliate invoice/payment contracts (full finance lifecycle in M07). */

export const INVOICE_STATUSES = [
  'draft',
  'awaiting_upload',
  'uploaded',
  'under_review',
  'approved',
  'rejected',
  'paid',
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const PAYMENT_STATUSES = [
  'pending',
  'processing',
  'paid',
  'failed',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export type AffiliateInvoiceSummary = {
  id: string;
  affiliate_id: string;
  /** Unique human reference (INV-YYYYMM-####). Present after M07 generation. */
  invoice_reference?: string | null;
  period_start: string;
  period_end: string;
  timezone?: string;
  currency: string;
  amount: number;
  approved_amount: number | null;
  invoice_status: InvoiceStatus;
  payment_status: PaymentStatus | null;
  payment_date: string | null;
  payment_reference?: string | null;
  notes: string | null;
  rejection_reason?: string | null;
  has_document: boolean;
  ledger_event_count?: number;
  created_at: string;
  updated_at: string;
};

export type AffiliateInvoiceUploadInput = {
  invoice_id: string;
  /** Filename only; storage path is assigned server-side. */
  filename: string;
  content_type: string;
  byte_size: number;
};

export type AffiliateInvoiceUploadValidation =
  | { ok: true; value: AffiliateInvoiceUploadInput }
  | { ok: false; error: string };

const ALLOWED_CONTENT_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
]);

const MAX_BYTES = 10 * 1024 * 1024;

export function validateAffiliateInvoiceUpload(
  input: unknown,
  sessionAffiliateId: string,
  invoiceAffiliateId: string,
): AffiliateInvoiceUploadValidation {
  if (sessionAffiliateId !== invoiceAffiliateId) {
    return { ok: false, error: 'FORBIDDEN' };
  }
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Upload payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const invoice_id = String(data.invoice_id ?? '').trim();
  const filename = String(data.filename ?? '').trim();
  const content_type = String(data.content_type ?? '').trim().toLowerCase();
  const byte_size = Number(data.byte_size);

  if (!invoice_id) return { ok: false, error: 'invoice_id is required.' };
  if (!filename || filename.includes('/') || filename.includes('\\')) {
    return { ok: false, error: 'filename must be a basename without path separators.' };
  }
  if (!ALLOWED_CONTENT_TYPES.has(content_type)) {
    return {
      ok: false,
      error: 'content_type must be application/pdf, image/png, or image/jpeg.',
    };
  }
  if (!Number.isFinite(byte_size) || byte_size <= 0 || byte_size > MAX_BYTES) {
    return {
      ok: false,
      error: `byte_size must be between 1 and ${MAX_BYTES} bytes.`,
    };
  }

  return {
    ok: true,
    value: { invoice_id, filename, content_type, byte_size },
  };
}

/** Document access is owner or admin only — never cross-affiliate. */
export function canAccessInvoiceDocument(input: {
  actor_affiliate_id: string | null;
  is_admin: boolean;
  invoice_affiliate_id: string;
}): boolean {
  if (input.is_admin) return true;
  return (
    Boolean(input.actor_affiliate_id) &&
    input.actor_affiliate_id === input.invoice_affiliate_id
  );
}
