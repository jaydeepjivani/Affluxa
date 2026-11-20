import { canAffiliateUploadInvoice, type AffiliateInvoiceSummary, type InvoiceStatus } from '@affluxa/shared';

/**
 * Pure helpers for /portal/invoices (safe for client components). Affiliate-facing
 * wording for the finance lifecycle; the rules themselves come from @affluxa/shared.
 */

/** Same limits as validateAffiliateInvoiceUpload (shared/affiliate-invoices.ts). */
export const INVOICE_UPLOAD_ACCEPT = 'application/pdf,image/png,image/jpeg';
export const INVOICE_UPLOAD_MAX_BYTES = 10 * 1024 * 1024;

/** Plain-language status for partners. */
export const PORTAL_INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: 'Being prepared',
  awaiting_upload: 'Upload needed',
  uploaded: 'Uploaded',
  under_review: 'In review',
  approved: 'Approved',
  rejected: 'Needs changes',
  paid: 'Paid',
};

export function portalInvoiceStatusLabel(status: string): string {
  return PORTAL_INVOICE_STATUS_LABEL[status as InvoiceStatus] ?? status.replace(/_/g, ' ');
}

/**
 * The portal offers an upload while the invoice waits for one, has one, or was rejected.
 * Same rule as the service (canAffiliateUploadInvoice: draft, awaiting upload, uploaded, rejected).
 */
export function canUploadInvoice(status: string): boolean {
  return canAffiliateUploadInvoice(status as InvoiceStatus);
}

/** Needs the partner to act: no document yet, or a corrected one is required. */
export function needsUpload(status: string): boolean {
  return status === 'awaiting_upload' || status === 'rejected';
}

export type PortalInvoiceStep = { key: string; label: string; state: 'done' | 'current' | 'todo' | 'bad' };

/** Four-step progress line: Upload → Review → Approved → Paid. */
export function portalInvoiceSteps(status: string): PortalInvoiceStep[] {
  const index: Record<string, number> = { draft: 0, awaiting_upload: 0, rejected: 1, uploaded: 1, under_review: 1, approved: 2, paid: 3 };
  const current = index[status] ?? 0;
  return [
    { key: 'upload', label: 'Upload' },
    { key: 'review', label: status === 'rejected' ? 'Needs changes' : 'Review' },
    { key: 'approved', label: 'Approved' },
    { key: 'paid', label: 'Paid' },
  ].map((step, i) => ({
    ...step,
    state:
      status === 'rejected' && i === 1
        ? 'bad'
        : i < current || (status === 'paid' && i === 3)
          ? 'done'
          : i === current
            ? 'current'
            : 'todo',
  }));
}

/** One-line explanation of what happens next, for the selected invoice. */
export function portalInvoiceExplain(invoice: Pick<AffiliateInvoiceSummary, 'invoice_status' | 'payment_status'>, amountText: string, paymentDateText: string | null): string {
  switch (invoice.invoice_status) {
    case 'draft':
      return 'Statement is being prepared.';
    case 'awaiting_upload':
      return `Upload a tax invoice for ${amountText} so Affluxa can review and pay it.`;
    case 'uploaded':
      return 'Received. Affluxa will review it shortly.';
    case 'under_review':
      return 'Affluxa is checking your invoice against the statement.';
    case 'approved':
      if (invoice.payment_status === 'processing') return 'Approved and on its way — payment is being processed.';
      if (invoice.payment_status === 'failed') return 'Approved, but the payment failed. Affluxa will retry or contact you.';
      return 'Approved — payment is scheduled.';
    case 'rejected':
      return 'Affluxa needs a corrected invoice. See the reason below and upload again.';
    case 'paid':
      return paymentDateText ? `Paid on ${paymentDateText}.` : 'Paid.';
    default:
      return '';
  }
}

/** Newest settlement period first. */
export function sortInvoices<T extends Pick<AffiliateInvoiceSummary, 'period_start' | 'created_at'>>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.period_start.localeCompare(a.period_start) || b.created_at.localeCompare(a.created_at));
}

/** The newest invoice that needs an upload (rejected or awaiting upload), if any. */
export function invoiceNeedingUpload<T extends Pick<AffiliateInvoiceSummary, 'period_start' | 'created_at' | 'invoice_status'>>(rows: T[]): T | null {
  return sortInvoices(rows).find((row) => needsUpload(row.invoice_status)) ?? null;
}

/** The amount that counts for the partner: approved if set, otherwise the settlement amount. */
export function effectiveAmount(invoice: Pick<AffiliateInvoiceSummary, 'amount' | 'approved_amount'>): number {
  return invoice.approved_amount ?? invoice.amount;
}

export type InvoiceTotals = {
  paid: Array<{ amount: number; currency: string }>;
  paidCount: number;
  onItsWay: Array<{ amount: number; currency: string }>;
  lastPaid: AffiliateInvoiceSummary | null;
};

/** KPI inputs: paid in `year`, uploaded/in review/approved but unpaid, and the latest paid invoice. */
export function invoiceTotals(rows: AffiliateInvoiceSummary[], year: number): InvoiceTotals {
  const isPaid = (row: AffiliateInvoiceSummary) => row.invoice_status === 'paid' || row.payment_status === 'paid';
  const paidRows = rows.filter((row) => isPaid(row) && (row.payment_date ?? row.period_end).startsWith(String(year)));
  const waiting = rows.filter((row) => !isPaid(row) && ['uploaded', 'under_review', 'approved'].includes(row.invoice_status));
  const lastPaid =
    rows
      .filter(isPaid)
      .sort((a, b) => (b.payment_date ?? b.period_end).localeCompare(a.payment_date ?? a.period_end))[0] ?? null;
  return {
    paid: paidRows.map((row) => ({ amount: effectiveAmount(row), currency: row.currency })),
    paidCount: paidRows.length,
    onItsWay: waiting.map((row) => ({ amount: effectiveAmount(row), currency: row.currency })),
    lastPaid,
  };
}

/** "PDF" / "PNG" / "JPG" for a content type, falling back to the file extension. */
export function fileKind(contentType: string, filename = ''): string {
  if (contentType === 'application/pdf') return 'PDF';
  if (contentType === 'image/png') return 'PNG';
  if (contentType === 'image/jpeg') return 'JPG';
  const ext = filename.split('.').pop();
  return ext && ext !== filename ? ext.slice(0, 4).toUpperCase() : 'FILE';
}

export function fileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Last path segment: browsers may report "C:\\fakepath\\x.pdf" or a relative path on drop. */
export function baseFilename(name: string): string {
  return name.split(/[\\/]/).pop()?.trim() ?? '';
}

/** "1 Oct – 31 Oct 2026" for a YYYY-MM-DD period (falls back to the raw values). */
export function periodRange(start: string, end: string): string {
  const parse = (v: string) => {
    const d = new Date(`${v}T12:00:00Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const a = parse(start);
  const b = parse(end);
  if (!a || !b) return `${start} → ${end}`;
  const day = (d: Date, withYear: boolean) =>
    new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(d);
  return `${day(a, a.getUTCFullYear() !== b.getUTCFullYear())} – ${day(b, true)}`;
}
