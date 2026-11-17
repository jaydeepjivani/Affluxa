/**
 * M07 admin finance service — generation, review, payments, reconciliation.
 * Uses in-memory FinanceMemoryStore when live Supabase is unavailable (ADR-037).
 */

import {
  type AffiliateInvoiceSummary,
  type GenerateInvoicesInput,
  type InvoiceDocumentRecord,
  type InvoiceRecord,
  type PaymentHistoryRecord,
  type PayoutLedgerEntry,
  type SettlementPreview,
  validateApproveRejectInput,
  validateGenerateInvoicesInput,
  validatePaymentUpdateInput,
} from '@affluxa/shared';
import { getFinanceRuntimeStore } from './runtime-store';
import { seedAffiliatePortalStore } from '@/lib/affiliate-portal/portal-runtime-store';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

export function toInvoiceSummary(row: InvoiceRecord): AffiliateInvoiceSummary {
  return {
    id: row.id,
    affiliate_id: row.affiliate_id,
    invoice_reference: row.invoice_reference,
    period_start: row.period_start,
    period_end: row.period_end,
    timezone: row.timezone,
    currency: row.currency,
    amount: row.amount,
    approved_amount: row.approved_amount,
    invoice_status: row.invoice_status,
    payment_status: row.payment_status,
    payment_date: row.payment_date,
    payment_reference: row.payment_reference,
    notes: row.notes,
    rejection_reason: row.rejection_reason,
    has_document: row.has_document,
    ledger_event_count: row.ledger_event_count,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** Keep affiliate portal list in sync with finance store for BFF reads. */
export function syncPortalInvoices(): void {
  const finance = getFinanceRuntimeStore();
  seedAffiliatePortalStore({
    invoices: finance.listInvoices().map(toInvoiceSummary),
  });
}

export function seedFinanceLedgerForTests(entries: PayoutLedgerEntry[]): void {
  getFinanceRuntimeStore().seedLedger(entries);
  syncPortalInvoices();
}

export function seedFinanceAffiliateForTests(affiliateId: string): void {
  getFinanceRuntimeStore().seedAffiliate(affiliateId);
}

export async function listAdminInvoices(options?: {
  affiliate_id?: string;
  invoice_status?: string;
  period_start?: string;
  period_end?: string;
}): Promise<ServiceResult<AffiliateInvoiceSummary[]>> {
  const store = getFinanceRuntimeStore();
  const rows = store.listInvoices({
    affiliate_id: options?.affiliate_id,
    period_start: options?.period_start,
    period_end: options?.period_end,
    invoice_status: options?.invoice_status as InvoiceRecord['invoice_status'] | undefined,
  });
  return { ok: true, value: rows.map(toInvoiceSummary) };
}

export async function getAdminInvoice(
  id: string,
): Promise<
  ServiceResult<{
    invoice: AffiliateInvoiceSummary;
    documents: InvoiceDocumentRecord[];
    payment_history: PaymentHistoryRecord[];
    reconciliation:
      | { ok: true; expected: number; event_count: number }
      | { ok: false; error: string; expected?: number };
  }>
> {
  const store = getFinanceRuntimeStore();
  const invoice = store.getInvoice(id);
  if (!invoice) {
    return { ok: false, error: 'Invoice not found.', status: 404 };
  }
  return {
    ok: true,
    value: {
      invoice: toInvoiceSummary(invoice),
      documents: store.listDocuments(id),
      payment_history: store.listPaymentHistory(id),
      reconciliation: store.reconcileInvoice(id),
    },
  };
}

export async function previewInvoiceGeneration(
  input: unknown,
): Promise<ServiceResult<SettlementPreview[]>> {
  const parsed = validateGenerateInvoicesInput(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }
  const store = getFinanceRuntimeStore();
  return { ok: true, value: store.previewSettlement(parsed.value) };
}

export async function generateInvoices(
  input: unknown,
  actorId: string,
): Promise<
  ServiceResult<{
    created: AffiliateInvoiceSummary[];
    skipped: Array<{ affiliate_id: string; reason: string; invoice_id?: string }>;
    previews: SettlementPreview[];
  }>
> {
  const parsed = validateGenerateInvoicesInput(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }
  const store = getFinanceRuntimeStore();
  const result = store.generateInvoices(parsed.value as GenerateInvoicesInput, actorId);
  if (!result.ok) {
    return { ok: false, error: result.error, status: 400 };
  }
  syncPortalInvoices();
  return {
    ok: true,
    value: {
      created: result.value.created.map(toInvoiceSummary),
      skipped: result.value.skipped,
      previews: result.value.previews,
    },
  };
}

export async function reviewInvoice(
  invoiceId: string,
  actorId: string,
  input: unknown,
): Promise<ServiceResult<AffiliateInvoiceSummary>> {
  const parsed = validateApproveRejectInput(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }
  const store = getFinanceRuntimeStore();
  const result = store.reviewInvoice(invoiceId, actorId, parsed.value.action, {
    approved_amount: parsed.value.approved_amount,
    rejection_reason: parsed.value.rejection_reason,
    notes: parsed.value.notes,
  });
  if (!result.ok) {
    return { ok: false, error: result.error, status: result.status };
  }
  syncPortalInvoices();
  return { ok: true, value: toInvoiceSummary(result.value) };
}

export async function updateInvoicePayment(
  invoiceId: string,
  actorId: string,
  input: unknown,
): Promise<
  ServiceResult<{
    invoice: AffiliateInvoiceSummary;
    history: PaymentHistoryRecord;
  }>
> {
  const parsed = validatePaymentUpdateInput(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }
  const store = getFinanceRuntimeStore();
  const result = store.updatePayment(invoiceId, actorId, parsed.value);
  if (!result.ok) {
    return { ok: false, error: result.error, status: result.status };
  }
  syncPortalInvoices();
  return {
    ok: true,
    value: {
      invoice: toInvoiceSummary(result.value.invoice),
      history: result.value.history,
    },
  };
}

export async function listPayments(options?: {
  affiliate_id?: string;
}): Promise<
  ServiceResult<
    Array<
      AffiliateInvoiceSummary & {
        latest_payment_note: string | null;
      }
    >
  >
> {
  const store = getFinanceRuntimeStore();
  const rows = store
    .listInvoices({ affiliate_id: options?.affiliate_id })
    .filter(
      (r) =>
        r.payment_status != null ||
        r.invoice_status === 'approved' ||
        r.invoice_status === 'paid',
    )
    .map((r) => {
      const history = store.listPaymentHistory(r.id);
      return {
        ...toInvoiceSummary(r),
        latest_payment_note: history[0]?.note ?? r.notes,
      };
    });
  return { ok: true, value: rows };
}

export async function listPaymentHistoryForAffiliate(
  affiliateId: string,
): Promise<ServiceResult<PaymentHistoryRecord[]>> {
  const store = getFinanceRuntimeStore();
  const rows = store
    .listPaymentHistory()
    .filter((h) => h.affiliate_id === affiliateId);
  return { ok: true, value: rows };
}
