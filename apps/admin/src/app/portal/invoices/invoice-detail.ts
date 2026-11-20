import type { AffiliateInvoiceSummary, InvoiceDocumentRecord, PaymentHistoryRecord } from '@affluxa/shared';
import { toInvoiceSummary } from '@/lib/finance/finance-service';
import { getFinanceRuntimeStore } from '@/lib/finance/runtime-store';
import { getAffiliatePortalStore } from '@/lib/affiliate-portal/portal-runtime-store';

export type PortalInvoiceDetail = {
  invoice: AffiliateInvoiceSummary;
  documents: InvoiceDocumentRecord[];
  payment_history: PaymentHistoryRecord[];
};

export type PortalInvoiceDetailResult = { ok: true; value: PortalInvoiceDetail } | { ok: false; error: string; status: number };

/**
 * Read-only mirror of GET /api/affiliate/invoices/[id] (the service has no detail call):
 * the finance store first, then the portal stub rows; own invoices only, documents and
 * payment history filtered to the session's affiliate.
 */
export function loadPortalInvoiceDetail(sessionAffiliateId: string, invoiceId: string): PortalInvoiceDetailResult {
  const finance = getFinanceRuntimeStore();
  const financeInvoice = finance.getInvoice(invoiceId);
  if (financeInvoice) {
    if (financeInvoice.affiliate_id !== sessionAffiliateId) return { ok: false, error: 'FORBIDDEN', status: 403 };
    return {
      ok: true,
      value: {
        invoice: toInvoiceSummary(financeInvoice),
        documents: finance.listDocuments(invoiceId, sessionAffiliateId),
        payment_history: finance.listPaymentHistory(invoiceId).filter((h) => h.affiliate_id === sessionAffiliateId),
      },
    };
  }
  const invoice = getAffiliatePortalStore().invoices.find((row) => row.id === invoiceId);
  if (!invoice) return { ok: false, error: 'Invoice not found.', status: 404 };
  if (invoice.affiliate_id !== sessionAffiliateId) return { ok: false, error: 'FORBIDDEN', status: 403 };
  return { ok: true, value: { invoice, documents: [], payment_history: [] } };
}
