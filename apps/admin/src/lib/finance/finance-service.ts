/**
 * M07 admin finance service — generation, review, payments, reconciliation.
 * Uses in-memory FinanceMemoryStore when live Supabase is unavailable (ADR-037).
 */

import {
  auditChangeMetadata,
  latestLedgerEntriesPerLead,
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
import { affiliateIsHidden, affiliateListGate, resolvePartnerScope, retainAffiliateRows, limitAffiliateIds } from '@/lib/affiliates/partner-scope';
import { createClient } from '@/lib/supabase/server';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { createServiceClient } from '@/lib/supabase/service';
import {
  dbGetInvoice,
  dbInsertPaymentHistory,
  dbInsertSnapshot,
  dbListDocuments,
  dbListInvoices,
  dbListPaymentHistory,
  dbUpsertInvoice,
} from './supabase-finance-repository';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

async function writeAudit(
  actorId: string,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  try {
    const supabase = await createClient();
    await supabase.from('admin_audit_logs').insert({
      actor_id: actorId,
      action,
      resource_type: 'invoice',
      resource_id: resourceId,
      metadata,
    });
  } catch {
    // Live DB may be unavailable in agent/CI; audit best-effort.
  }
}

/**
 * Prefer authoritative lead_payout_history via service role when configured.
 * Falls back to in-memory ledger (ADR-037) when Supabase env is missing.
 */
export async function hydrateLedgerFromDatabase(): Promise<'db' | 'memory'> {
  if (!hasServiceRoleConfigured()) return 'memory';
  const store = getFinanceRuntimeStore();
  try {
    const supabase = createServiceClient();
    const { data, error } = await supabase.from('lead_payout_history').select(
      'id, event_id, payout, currency, occurred_at, received_at, lead_id, leads!inner(affiliate_id, deleted_at)',
    );
    if (error || !data) return 'memory';
    const rows = [...(data as Array<Record<string, unknown>>)].sort((a, b) => {
      const time = Date.parse(String(a.occurred_at)) - Date.parse(String(b.occurred_at));
      if (time !== 0) return time;
      return Date.parse(String(a.received_at ?? '')) - Date.parse(String(b.received_at ?? ''));
    });
    const entries: PayoutLedgerEntry[] = [];
    for (const row of rows) {
      const leads = row.leads as { affiliate_id?: string; deleted_at?: string | null } | null;
      const affiliateId = leads?.affiliate_id;
      if (!affiliateId || leads?.deleted_at) continue;
      entries.push({
        id: String(row.id),
        affiliate_id: affiliateId,
        lead_id: row.lead_id ? String(row.lead_id) : null,
        event_id: String(row.event_id),
        payout: Number(row.payout),
        currency: String(row.currency ?? 'USD'),
        occurred_at: String(row.occurred_at),
      });
    }
    const payable = latestLedgerEntriesPerLead(entries);
    if (payable.length === 0) return 'memory';
    store.ledger = [];
    store.seedLedger(payable);
    return 'db';
  } catch {
    return 'memory';
  }
}

/** Load live invoices so generate/review see period duplicates (ADR-048). */
export async function hydrateInvoicesFromDatabase(): Promise<'db' | 'memory'> {
  if (!hasServiceRoleConfigured()) return 'memory';
  const fromDb = await dbListInvoices();
  if (!fromDb || fromDb.length === 0) return 'memory';
  const store = getFinanceRuntimeStore();
  for (const row of fromDb) {
    store.invoices.set(row.id, row);
    store.affiliateIds.add(row.affiliate_id);
    const match = /^INV-(\d{6})-(\d+)$/.exec(row.invoice_reference);
    if (match) {
      const periodLabel = match[1]!;
      const seq = Number(match[2]);
      const current = store.sequenceByPeriod.get(periodLabel) ?? 0;
      if (seq > current) store.sequenceByPeriod.set(periodLabel, seq);
    }
  }
  return 'db';
}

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
  const gate = affiliateListGate(await resolvePartnerScope(), options?.affiliate_id);
  if (gate.kind === 'empty') return { ok: true, value: [] };
  const affiliate_id = gate.kind === 'eq' ? gate.id : undefined;
  const affiliate_ids = gate.kind === 'in' ? gate.ids : undefined;
  if (hasServiceRoleConfigured()) {
    const fromDb = await dbListInvoices({
      affiliate_id,
      affiliate_ids,
      period_start: options?.period_start,
      period_end: options?.period_end,
      invoice_status: options?.invoice_status,
    });
    if (fromDb) {
      return { ok: true, value: fromDb.map(toInvoiceSummary) };
    }
  }
  const store = getFinanceRuntimeStore();
  const rows = retainAffiliateRows(
    gate.kind === 'in' ? { mode: 'assigned', managerId: '', affiliateIds: gate.ids } : { mode: 'all' },
    store.listInvoices({
      affiliate_id,
      period_start: options?.period_start,
      period_end: options?.period_end,
      invoice_status: options?.invoice_status as InvoiceRecord['invoice_status'] | undefined,
    }),
    (row) => row.affiliate_id,
  );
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
  let invoice = store.getInvoice(id);
  if (!invoice && hasServiceRoleConfigured()) {
    invoice = await dbGetInvoice(id);
    if (invoice) store.invoices.set(invoice.id, invoice);
  }
  if (!invoice || (await affiliateIsHidden(invoice.affiliate_id))) {
    return { ok: false, error: 'Invoice not found.', status: 404 };
  }
  const documents = hasServiceRoleConfigured()
    ? await dbListDocuments(id)
    : store.listDocuments(id);
  const payment_history = hasServiceRoleConfigured()
    ? await dbListPaymentHistory(id)
    : store.listPaymentHistory(id);
  return {
    ok: true,
    value: {
      invoice: toInvoiceSummary({
        ...invoice,
        has_document: documents.length > 0 || invoice.has_document,
      }),
      documents,
      payment_history,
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
  const affiliate_ids = await limitAffiliateIds(parsed.value.affiliate_ids);
  const scope = await resolvePartnerScope();
  if (scope.mode === 'assigned' && !(affiliate_ids && affiliate_ids.length)) {
    return { ok: true, value: [] };
  }
  await hydrateLedgerFromDatabase();
  const store = getFinanceRuntimeStore();
  return { ok: true, value: store.previewSettlement({ ...parsed.value, affiliate_ids: scope.mode === 'assigned' ? affiliate_ids : parsed.value.affiliate_ids }) };
}

export async function generateInvoices(
  input: unknown,
  actorId: string,
): Promise<
  ServiceResult<{
    created: AffiliateInvoiceSummary[];
    skipped: Array<{ affiliate_id: string; reason: string; invoice_id?: string }>;
    previews: SettlementPreview[];
    ledger_source: 'db' | 'memory';
  }>
> {
  const parsed = validateGenerateInvoicesInput(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }
  const affiliate_ids = await limitAffiliateIds(parsed.value.affiliate_ids);
  const scope = await resolvePartnerScope();
  const ledger_source = await hydrateLedgerFromDatabase();
  await hydrateInvoicesFromDatabase();
  if (scope.mode === 'assigned' && !(affiliate_ids && affiliate_ids.length)) {
    return { ok: true, value: { created: [], skipped: [], previews: [], ledger_source } };
  }
  const store = getFinanceRuntimeStore();
  const result = store.generateInvoices(
    { ...parsed.value, affiliate_ids: scope.mode === 'assigned' ? affiliate_ids : parsed.value.affiliate_ids } as GenerateInvoicesInput,
    actorId,
  );
  if (!result.ok) {
    return { ok: false, error: result.error, status: 400 };
  }
  if (hasServiceRoleConfigured()) {
    for (const row of result.value.created) {
      const persisted = await dbUpsertInvoice(row);
      if (!persisted.ok) {
        return { ok: false, error: persisted.error, status: 500 };
      }
      const snap = store.snapshots.find((s) => s.invoice_id === row.id);
      if (snap) await dbInsertSnapshot(snap);
    }
  }
  syncPortalInvoices();
  for (const row of result.value.created) {
    await writeAudit(
      actorId,
      'invoice.generate',
      row.id,
      auditChangeMetadata(
        null,
        {
          invoice_reference: row.invoice_reference,
          amount: row.amount,
          currency: row.currency,
          invoice_status: row.invoice_status,
          period_start: row.period_start,
          period_end: row.period_end,
        },
        { ledger_source },
      ),
    );
  }
  return {
    ok: true,
    value: {
      created: result.value.created.map(toInvoiceSummary),
      skipped: result.value.skipped,
      previews: result.value.previews,
      ledger_source,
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
  if (hasServiceRoleConfigured() && !store.getInvoice(invoiceId)) {
    const live = await dbGetInvoice(invoiceId);
    if (live) store.invoices.set(live.id, live);
  }
  const prior = store.getInvoice(invoiceId);
  const result = store.reviewInvoice(invoiceId, actorId, parsed.value.action, {
    approved_amount: parsed.value.approved_amount,
    rejection_reason: parsed.value.rejection_reason,
    notes: parsed.value.notes,
    allow_discrepancy: parsed.value.allow_discrepancy,
    discrepancy_reason: parsed.value.discrepancy_reason,
  });
  if (!result.ok) {
    return { ok: false, error: result.error, status: result.status };
  }
  if (hasServiceRoleConfigured()) {
    const persisted = await dbUpsertInvoice(result.value);
    if (!persisted.ok) {
      return { ok: false, error: persisted.error, status: 500 };
    }
    const history = store.listPaymentHistory(invoiceId)[0];
    if (history) await dbInsertPaymentHistory(history);
  }
  syncPortalInvoices();
  await writeAudit(
    actorId,
    parsed.value.action === 'approve' ? 'invoice.approve' : 'invoice.reject',
    invoiceId,
    auditChangeMetadata(
      prior
        ? {
            invoice_status: prior.invoice_status,
            payment_status: prior.payment_status,
            approved_amount: prior.approved_amount,
            rejection_reason: prior.rejection_reason,
          }
        : null,
      {
        invoice_status: result.value.invoice_status,
        payment_status: result.value.payment_status,
        approved_amount: result.value.approved_amount,
        rejection_reason: result.value.rejection_reason,
      },
    ),
  );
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
  if (hasServiceRoleConfigured() && !store.getInvoice(invoiceId)) {
    const live = await dbGetInvoice(invoiceId);
    if (live) store.invoices.set(live.id, live);
  }
  const prior = store.getInvoice(invoiceId);
  const result = store.updatePayment(invoiceId, actorId, parsed.value);
  if (!result.ok) {
    return { ok: false, error: result.error, status: result.status };
  }
  if (hasServiceRoleConfigured()) {
    const persisted = await dbUpsertInvoice(result.value.invoice);
    if (!persisted.ok) {
      return { ok: false, error: persisted.error, status: 500 };
    }
    await dbInsertPaymentHistory(result.value.history);
  }
  syncPortalInvoices();
  await writeAudit(
    actorId,
    'invoice.payment.update',
    invoiceId,
    auditChangeMetadata(
      prior
        ? {
            invoice_status: prior.invoice_status,
            payment_status: prior.payment_status,
            payment_date: prior.payment_date,
            payment_reference: prior.payment_reference,
          }
        : null,
      {
        invoice_status: result.value.invoice.invoice_status,
        payment_status: result.value.invoice.payment_status,
        payment_date: result.value.invoice.payment_date,
        payment_reference: result.value.invoice.payment_reference,
      },
    ),
  );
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
  const gate = affiliateListGate(await resolvePartnerScope(), options?.affiliate_id);
  if (gate.kind === 'empty') return { ok: true, value: [] };
  const store = getFinanceRuntimeStore();
  const rows = retainAffiliateRows(
    gate.kind === 'in' ? { mode: 'assigned', managerId: '', affiliateIds: gate.ids } : { mode: 'all' },
    store.listInvoices({ affiliate_id: gate.kind === 'eq' ? gate.id : undefined }),
    (row) => row.affiliate_id,
  )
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
  if (await affiliateIsHidden(affiliateId)) return { ok: true, value: [] };
  const store = getFinanceRuntimeStore();
  const rows = store
    .listPaymentHistory()
    .filter((h) => h.affiliate_id === affiliateId);
  return { ok: true, value: rows };
}
