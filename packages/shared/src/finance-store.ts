/** M07 in-memory finance runtime store (ADR-019 extension / ADR-037). */

import { randomUUID } from 'node:crypto';
import type { InvoiceStatus } from './affiliate-invoices';
import {
  assertSettlementAmount,
  buildSettlementPeriod,
  canAffiliateUploadInvoice,
  canTransitionInvoiceStatus,
  canTransitionPaymentStatus,
  filterLedgerForPeriod,
  formatInvoiceReference,
  invoiceStatusAfterUpload,
  ledgerSnapshotHash,
  reconcileInvoiceToLedger,
  sumLedgerPayouts,
  type GenerateInvoicesInput,
  type InvoiceDocumentRecord,
  type InvoiceRecord,
  type PaymentHistoryRecord,
  type PayoutLedgerEntry,
  type PayoutSnapshotRecord,
  type SettlementPreview,
} from './finance';
import { buildInvoiceStoragePath } from './finance';
import {
  validateAffiliateInvoiceUpload,
  type AffiliateInvoiceUploadInput,
} from './affiliate-invoices';

export class FinanceMemoryStore {
  invoices = new Map<string, InvoiceRecord>();
  documents: InvoiceDocumentRecord[] = [];
  paymentHistory: PaymentHistoryRecord[] = [];
  snapshots: PayoutSnapshotRecord[] = [];
  ledger: PayoutLedgerEntry[] = [];
  /** affiliate_id set known to the store (for generation targets). */
  affiliateIds = new Set<string>();
  timezone = 'UTC';
  currency = 'USD';
  sequenceByPeriod = new Map<string, number>();
  audit: Array<{
    action: string;
    resource_id: string;
    actor_id: string | null;
    metadata: Record<string, unknown>;
    created_at: string;
  }> = [];
  clockIso: string | null = null;

  nowIso(): string {
    return this.clockIso ?? new Date().toISOString();
  }

  newId(): string {
    return randomUUID();
  }

  reset(): void {
    this.invoices.clear();
    this.documents = [];
    this.paymentHistory = [];
    this.snapshots = [];
    this.ledger = [];
    this.affiliateIds.clear();
    this.sequenceByPeriod.clear();
    this.audit = [];
    this.clockIso = null;
    this.timezone = 'UTC';
    this.currency = 'USD';
  }

  seedAffiliate(affiliateId: string): void {
    this.affiliateIds.add(affiliateId);
  }

  seedLedger(entries: PayoutLedgerEntry[]): void {
    for (const entry of entries) {
      this.ledger.push(entry);
      this.affiliateIds.add(entry.affiliate_id);
    }
  }

  private nextReference(periodLabel: string): string {
    const current = this.sequenceByPeriod.get(periodLabel) ?? 0;
    const next = current + 1;
    this.sequenceByPeriod.set(periodLabel, next);
    return formatInvoiceReference(periodLabel, next);
  }

  private writeAudit(
    action: string,
    resourceId: string,
    actorId: string | null,
    metadata: Record<string, unknown>,
  ): void {
    this.audit.push({
      action,
      resource_id: resourceId,
      actor_id: actorId,
      metadata,
      created_at: this.nowIso(),
    });
  }

  listInvoices(filter?: {
    affiliate_id?: string;
    period_start?: string;
    period_end?: string;
    invoice_status?: InvoiceStatus;
  }): InvoiceRecord[] {
    let rows = [...this.invoices.values()];
    if (filter?.affiliate_id) {
      rows = rows.filter((r) => r.affiliate_id === filter.affiliate_id);
    }
    if (filter?.period_start) {
      rows = rows.filter((r) => r.period_start === filter.period_start);
    }
    if (filter?.period_end) {
      rows = rows.filter((r) => r.period_end === filter.period_end);
    }
    if (filter?.invoice_status) {
      rows = rows.filter((r) => r.invoice_status === filter.invoice_status);
    }
    return rows.sort((a, b) => b.period_start.localeCompare(a.period_start));
  }

  getInvoice(id: string): InvoiceRecord | null {
    return this.invoices.get(id) ?? null;
  }

  findByPeriod(
    affiliateId: string,
    periodStart: string,
    periodEnd: string,
  ): InvoiceRecord | null {
    for (const row of this.invoices.values()) {
      if (
        row.affiliate_id === affiliateId &&
        row.period_start === periodStart &&
        row.period_end === periodEnd
      ) {
        return row;
      }
    }
    return null;
  }

  previewSettlement(input: GenerateInvoicesInput): SettlementPreview[] {
    const timezone = input.timezone ?? this.timezone;
    const currency = (input.currency ?? this.currency).toUpperCase();
    const period = buildSettlementPeriod(input.year, input.month, timezone);
    const targets =
      input.affiliate_ids && input.affiliate_ids.length > 0
        ? input.affiliate_ids
        : [...this.affiliateIds];

    return targets.map((affiliate_id) => {
      const entries = filterLedgerForPeriod(
        this.ledger,
        affiliate_id,
        period,
        currency,
      );
      const summed = sumLedgerPayouts(entries);
      const existing = this.findByPeriod(
        affiliate_id,
        period.period_start,
        period.period_end,
      );
      return {
        affiliate_id,
        period,
        currency,
        gross_amount: summed.gross_amount,
        event_count: summed.event_count,
        existing_invoice_id: existing?.id ?? null,
        existing_invoice_status: existing?.invoice_status ?? null,
      };
    });
  }

  generateInvoices(
    input: GenerateInvoicesInput,
    actorId: string | null,
  ): {
    ok: true;
    value: {
      created: InvoiceRecord[];
      skipped: Array<{ affiliate_id: string; reason: string; invoice_id?: string }>;
      previews: SettlementPreview[];
    };
  } | { ok: false; error: string } {
    const timezone = input.timezone ?? this.timezone;
    const currency = (input.currency ?? this.currency).toUpperCase();
    let period;
    try {
      period = buildSettlementPeriod(input.year, input.month, timezone);
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Invalid period.',
      };
    }

    const previews = this.previewSettlement({ ...input, timezone, currency });
    const created: InvoiceRecord[] = [];
    const skipped: Array<{
      affiliate_id: string;
      reason: string;
      invoice_id?: string;
    }> = [];
    const now = this.nowIso();

    for (const preview of previews) {
      if (!input.include_zero && preview.event_count === 0) {
        skipped.push({
          affiliate_id: preview.affiliate_id,
          reason: 'zero_ledger_events',
        });
        continue;
      }

      const existing = this.findByPeriod(
        preview.affiliate_id,
        period.period_start,
        period.period_end,
      );

      if (existing) {
        const regeneratable =
          existing.invoice_status === 'draft' ||
          existing.invoice_status === 'awaiting_upload';
        if (!input.force_regenerate || !regeneratable) {
          skipped.push({
            affiliate_id: preview.affiliate_id,
            reason: 'duplicate_period',
            invoice_id: existing.id,
          });
          continue;
        }
        // Regenerate amounts/snapshot for draft/awaiting_upload only.
        const entries = filterLedgerForPeriod(
          this.ledger,
          preview.affiliate_id,
          period,
          currency,
        );
        existing.amount = preview.gross_amount;
        existing.ledger_event_count = preview.event_count;
        existing.currency = currency;
        existing.timezone = timezone;
        existing.updated_at = now;
        existing.generated_by = actorId;
        this.snapshots = this.snapshots.filter((s) => s.invoice_id !== existing.id);
        this.snapshots.push({
          id: this.newId(),
          invoice_id: existing.id,
          affiliate_id: existing.affiliate_id,
          period_start: period.period_start,
          period_end: period.period_end,
          currency,
          gross_amount: preview.gross_amount,
          event_count: preview.event_count,
          ledger_hash: ledgerSnapshotHash(entries),
          created_at: now,
        });
        this.writeAudit('invoice.regenerate', existing.id, actorId, {
          amount: existing.amount,
          period: period.label,
        });
        created.push(existing);
        continue;
      }

      const entries = filterLedgerForPeriod(
        this.ledger,
        preview.affiliate_id,
        period,
        currency,
      );
      const id = this.newId();
      const record: InvoiceRecord = {
        id,
        invoice_reference: this.nextReference(period.label),
        affiliate_id: preview.affiliate_id,
        period_start: period.period_start,
        period_end: period.period_end,
        timezone,
        currency,
        amount: preview.gross_amount,
        approved_amount: null,
        invoice_status: 'awaiting_upload',
        payment_status: null,
        payment_date: null,
        payment_reference: null,
        notes: null,
        rejection_reason: null,
        has_document: false,
        ledger_event_count: preview.event_count,
        generated_by: actorId,
        reviewed_by: null,
        reviewed_at: null,
        created_at: now,
        updated_at: now,
      };
      this.invoices.set(id, record);
      this.snapshots.push({
        id: this.newId(),
        invoice_id: id,
        affiliate_id: preview.affiliate_id,
        period_start: period.period_start,
        period_end: period.period_end,
        currency,
        gross_amount: preview.gross_amount,
        event_count: preview.event_count,
        ledger_hash: ledgerSnapshotHash(entries),
        created_at: now,
      });
      this.writeAudit('invoice.generate', id, actorId, {
        invoice_reference: record.invoice_reference,
        amount: record.amount,
        period: period.label,
        event_count: preview.event_count,
      });
      created.push(record);
    }

    return { ok: true, value: { created, skipped, previews } };
  }

  uploadDocument(
    sessionAffiliateId: string,
    actorId: string,
    input: unknown,
  ):
    | { ok: true; value: { storage_path: string; document: InvoiceDocumentRecord } }
    | { ok: false; error: string; status: number } {
    if (!input || typeof input !== 'object') {
      return { ok: false, error: 'Payload must be an object.', status: 400 };
    }
    const invoiceId = String(
      (input as Record<string, unknown>).invoice_id ?? '',
    ).trim();
    const invoice = this.invoices.get(invoiceId);
    if (!invoice) {
      return { ok: false, error: 'Invoice not found.', status: 404 };
    }
    if (invoice.affiliate_id !== sessionAffiliateId) {
      return { ok: false, error: 'FORBIDDEN', status: 403 };
    }
    if (!canAffiliateUploadInvoice(invoice.invoice_status)) {
      return {
        ok: false,
        error: `Cannot upload for invoice status ${invoice.invoice_status}.`,
        status: 409,
      };
    }

    const parsed = validateAffiliateInvoiceUpload(
      input,
      sessionAffiliateId,
      invoice.affiliate_id,
    );
    if (!parsed.ok) {
      return {
        ok: false,
        error: parsed.error,
        status: parsed.error === 'FORBIDDEN' ? 403 : 400,
      };
    }

    let nextStatus: InvoiceStatus;
    try {
      nextStatus = invoiceStatusAfterUpload(invoice.invoice_status);
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Upload not allowed.',
        status: 409,
      };
    }
    const transition = canTransitionInvoiceStatus(
      invoice.invoice_status,
      nextStatus,
    );
    if (!transition.ok && invoice.invoice_status !== nextStatus) {
      return { ok: false, error: transition.error, status: 409 };
    }

    const storage_path = buildInvoiceStoragePath(
      sessionAffiliateId,
      invoice.id,
      (parsed.value as AffiliateInvoiceUploadInput).filename,
    );
    const now = this.nowIso();
    const document: InvoiceDocumentRecord = {
      id: this.newId(),
      invoice_id: invoice.id,
      affiliate_id: sessionAffiliateId,
      storage_path,
      filename: parsed.value.filename,
      content_type: parsed.value.content_type,
      byte_size: parsed.value.byte_size,
      uploaded_by: actorId,
      created_at: now,
    };
    this.documents.push(document);
    invoice.has_document = true;
    invoice.invoice_status = nextStatus;
    invoice.rejection_reason = null;
    invoice.updated_at = now;
    this.writeAudit('invoice.upload', invoice.id, actorId, {
      storage_path,
      filename: document.filename,
      byte_size: document.byte_size,
    });
    return { ok: true, value: { storage_path, document } };
  }

  reviewInvoice(
    invoiceId: string,
    actorId: string,
    action: 'approve' | 'reject',
    options?: {
      approved_amount?: number;
      rejection_reason?: string;
      notes?: string | null;
      allow_discrepancy?: boolean;
      discrepancy_reason?: string;
    },
  ):
    | { ok: true; value: InvoiceRecord }
    | { ok: false; error: string; status: number } {
    const invoice = this.invoices.get(invoiceId);
    if (!invoice) {
      return { ok: false, error: 'Invoice not found.', status: 404 };
    }

    const nextStatus: InvoiceStatus =
      action === 'approve' ? 'approved' : 'rejected';
    // Allow review from uploaded or under_review (auto-move uploaded → under_review).
    if (invoice.invoice_status === 'uploaded') {
      const toReview = canTransitionInvoiceStatus('uploaded', 'under_review');
      if (!toReview.ok) {
        return { ok: false, error: toReview.error, status: 409 };
      }
      invoice.invoice_status = 'under_review';
    }

    const transition = canTransitionInvoiceStatus(
      invoice.invoice_status,
      nextStatus,
    );
    if (!transition.ok) {
      return { ok: false, error: transition.error, status: 409 };
    }

    const now = this.nowIso();
    if (action === 'approve') {
      const reconciled = this.reconcileInvoice(invoiceId);
      if (!reconciled.ok && !options?.allow_discrepancy) {
        return {
          ok: false,
          error: reconciled.error ?? 'Invoice does not reconcile to ledger.',
          status: 409,
        };
      }
      const amount =
        options?.approved_amount != null
          ? assertSettlementAmount(options.approved_amount)
          : invoice.amount;
      if (
        amount !== invoice.amount &&
        !options?.allow_discrepancy
      ) {
        return {
          ok: false,
          error:
            'approved_amount differs from settlement amount; set allow_discrepancy with discrepancy_reason.',
          status: 409,
        };
      }
      if (options?.allow_discrepancy && !options.discrepancy_reason?.trim()) {
        return {
          ok: false,
          error: 'discrepancy_reason is required when allow_discrepancy is set.',
          status: 400,
        };
      }
      invoice.approved_amount = amount;
      invoice.rejection_reason = null;
      const priorPayment = invoice.payment_status;
      invoice.payment_status = invoice.payment_status ?? 'pending';
      invoice.invoice_status = 'approved';
      const noteParts = [
        options?.notes ?? invoice.notes,
        options?.discrepancy_reason
          ? `Discrepancy: ${options.discrepancy_reason}`
          : null,
      ].filter(Boolean);
      invoice.notes = noteParts.length ? noteParts.join(' | ') : invoice.notes;
      if (priorPayment == null && invoice.payment_status === 'pending') {
        this.paymentHistory.push({
          id: this.newId(),
          invoice_id: invoice.id,
          affiliate_id: invoice.affiliate_id,
          from_status: null,
          to_status: 'pending',
          payment_date: null,
          payment_reference: null,
          note: 'Set pending on approval',
          actor_id: actorId,
          created_at: now,
        });
      }
    } else {
      if (!options?.rejection_reason?.trim()) {
        return {
          ok: false,
          error: 'rejection_reason is required when rejecting.',
          status: 400,
        };
      }
      invoice.rejection_reason = options.rejection_reason.trim();
      invoice.approved_amount = null;
      invoice.invoice_status = 'rejected';
      invoice.notes = options?.notes ?? invoice.notes;
    }
    invoice.reviewed_by = actorId;
    invoice.reviewed_at = now;
    invoice.updated_at = now;
    this.writeAudit(
      action === 'approve' ? 'invoice.approve' : 'invoice.reject',
      invoice.id,
      actorId,
      {
        approved_amount: invoice.approved_amount,
        rejection_reason: invoice.rejection_reason,
        allow_discrepancy: Boolean(options?.allow_discrepancy),
        discrepancy_reason: options?.discrepancy_reason ?? null,
      },
    );
    return { ok: true, value: invoice };
  }

  updatePayment(
    invoiceId: string,
    actorId: string,
    input: {
      payment_status: import('./affiliate-invoices').PaymentStatus;
      payment_date: string | null;
      payment_reference: string | null;
      note: string | null;
    },
  ):
    | { ok: true; value: { invoice: InvoiceRecord; history: PaymentHistoryRecord } }
    | { ok: false; error: string; status: number } {
    const invoice = this.invoices.get(invoiceId);
    if (!invoice) {
      return { ok: false, error: 'Invoice not found.', status: 404 };
    }
    if (
      invoice.invoice_status !== 'approved' &&
      invoice.invoice_status !== 'paid'
    ) {
      return {
        ok: false,
        error: 'Payment status can only be updated for approved invoices.',
        status: 409,
      };
    }

    const transition = canTransitionPaymentStatus(
      invoice.payment_status,
      input.payment_status,
    );
    if (!transition.ok) {
      return { ok: false, error: transition.error, status: 409 };
    }

    const from = invoice.payment_status;
    const now = this.nowIso();
    if (input.payment_status === 'paid') {
      const invoiceTransition = canTransitionInvoiceStatus(
        invoice.invoice_status,
        'paid',
      );
      if (!invoiceTransition.ok && invoice.invoice_status !== 'paid') {
        return { ok: false, error: invoiceTransition.error, status: 409 };
      }
      invoice.invoice_status = 'paid';
    }
    invoice.payment_status = input.payment_status;
    invoice.payment_date = input.payment_date;
    invoice.payment_reference = input.payment_reference;
    if (input.note) invoice.notes = input.note;
    invoice.updated_at = now;

    const history: PaymentHistoryRecord = {
      id: this.newId(),
      invoice_id: invoice.id,
      affiliate_id: invoice.affiliate_id,
      from_status: from,
      to_status: input.payment_status,
      payment_date: input.payment_date,
      payment_reference: input.payment_reference,
      note: input.note,
      actor_id: actorId,
      created_at: now,
    };
    this.paymentHistory.push(history);
    this.writeAudit('invoice.payment.update', invoice.id, actorId, {
      from_status: from,
      to_status: input.payment_status,
      payment_date: input.payment_date,
      payment_reference: input.payment_reference,
    });
    return { ok: true, value: { invoice, history } };
  }

  listPaymentHistory(invoiceId?: string): PaymentHistoryRecord[] {
    const rows = invoiceId
      ? this.paymentHistory.filter((h) => h.invoice_id === invoiceId)
      : [...this.paymentHistory];
    return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  listDocuments(invoiceId: string, affiliateId?: string): InvoiceDocumentRecord[] {
    return this.documents.filter(
      (d) =>
        d.invoice_id === invoiceId &&
        (affiliateId == null || d.affiliate_id === affiliateId),
    );
  }

  reconcileInvoice(invoiceId: string):
    | { ok: true; expected: number; event_count: number }
    | { ok: false; error: string; expected?: number } {
    const invoice = this.invoices.get(invoiceId);
    if (!invoice) return { ok: false, error: 'Invoice not found.' };
    const period = buildSettlementPeriod(
      Number(invoice.period_start.slice(0, 4)),
      Number(invoice.period_start.slice(5, 7)),
      invoice.timezone,
    );
    const entries = filterLedgerForPeriod(
      this.ledger,
      invoice.affiliate_id,
      period,
      invoice.currency,
    );
    const result = reconcileInvoiceToLedger(invoice.amount, entries);
    if (!result.ok) {
      return {
        ok: false,
        error: result.error,
        expected: result.expected,
      };
    }
    return {
      ok: true,
      expected: result.expected,
      event_count: entries.length,
    };
  }
}
