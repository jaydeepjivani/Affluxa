import type {
  InvoiceDocumentRecord,
  InvoiceRecord,
  PaymentHistoryRecord,
  PayoutSnapshotRecord,
} from '@affluxa/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/service';

function client(): SupabaseClient {
  return createServiceClient();
}

function asUuidOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  )
    ? value
    : null;
}

function mapInvoice(row: Record<string, unknown>): InvoiceRecord {
  return {
    id: String(row.id),
    invoice_reference: String(row.invoice_reference ?? ''),
    affiliate_id: String(row.affiliate_id),
    period_start: String(row.period_start),
    period_end: String(row.period_end),
    timezone: String(row.timezone ?? 'UTC'),
    currency: String(row.currency ?? 'USD'),
    amount: Number(row.amount ?? 0),
    approved_amount:
      row.approved_amount == null ? null : Number(row.approved_amount),
    invoice_status: row.invoice_status as InvoiceRecord['invoice_status'],
    payment_status:
      (row.payment_status as InvoiceRecord['payment_status']) ?? null,
    payment_date: row.payment_date == null ? null : String(row.payment_date),
    payment_reference:
      row.payment_reference == null ? null : String(row.payment_reference),
    notes: row.notes == null ? null : String(row.notes),
    rejection_reason:
      row.rejection_reason == null ? null : String(row.rejection_reason),
    has_document: false,
    ledger_event_count: Number(row.ledger_event_count ?? 0),
    generated_by: row.generated_by == null ? null : String(row.generated_by),
    reviewed_by: row.reviewed_by == null ? null : String(row.reviewed_by),
    reviewed_at: row.reviewed_at == null ? null : String(row.reviewed_at),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export async function dbListInvoices(filter?: {
  affiliate_id?: string;
  affiliate_ids?: string[];
  period_start?: string;
  period_end?: string;
  invoice_status?: string;
}): Promise<InvoiceRecord[] | null> {
  try {
    if (filter?.affiliate_ids && filter.affiliate_ids.length === 0) return [];
    let query = client()
      .from('affiliate_invoices')
      .select(
        'id, invoice_reference, affiliate_id, period_start, period_end, timezone, currency, amount, approved_amount, invoice_status, payment_status, payment_date, payment_reference, notes, rejection_reason, ledger_event_count, generated_by, reviewed_by, reviewed_at, created_at, updated_at',
      )
      .is('deleted_at', null)
      .order('created_at', {
      ascending: false,
    });
    if (filter?.affiliate_id) query = query.eq('affiliate_id', filter.affiliate_id);
    else if (filter?.affiliate_ids?.length) query = query.in('affiliate_id', filter.affiliate_ids);
    if (filter?.period_start) query = query.eq('period_start', filter.period_start);
    if (filter?.period_end) query = query.eq('period_end', filter.period_end);
    if (filter?.invoice_status) {
      query = query.eq('invoice_status', filter.invoice_status);
    }
    const { data, error } = await query;
    if (error || !data) return null;
    return (data as Record<string, unknown>[]).map(mapInvoice);
  } catch {
    return null;
  }
}

export async function dbGetInvoice(id: string): Promise<InvoiceRecord | null> {
  try {
    const { data, error } = await client()
      .from('affiliate_invoices')
      .select('*')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();
    if (error || !data) return null;
    return mapInvoice(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function dbUpsertInvoice(
  invoice: InvoiceRecord,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { error } = await client().from('affiliate_invoices').upsert({
      id: invoice.id,
      affiliate_id: invoice.affiliate_id,
      period_start: invoice.period_start,
      period_end: invoice.period_end,
      timezone: invoice.timezone,
      currency: invoice.currency,
      amount: invoice.amount,
      approved_amount: invoice.approved_amount,
      invoice_status: invoice.invoice_status,
      payment_status: invoice.payment_status,
      payment_date: invoice.payment_date,
      payment_reference: invoice.payment_reference,
      notes: invoice.notes,
      rejection_reason: invoice.rejection_reason,
      ledger_event_count: invoice.ledger_event_count,
      invoice_reference: invoice.invoice_reference,
      generated_by: asUuidOrNull(invoice.generated_by),
      reviewed_by: asUuidOrNull(invoice.reviewed_by),
      reviewed_at: invoice.reviewed_at,
      created_at: invoice.created_at,
      updated_at: invoice.updated_at,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to persist invoice.',
    };
  }
}

export async function dbInsertSnapshot(
  snapshot: PayoutSnapshotRecord,
): Promise<void> {
  await client().from('invoice_payout_snapshots').upsert({
    id: snapshot.id,
    invoice_id: snapshot.invoice_id,
    affiliate_id: snapshot.affiliate_id,
    period_start: snapshot.period_start,
    period_end: snapshot.period_end,
    currency: snapshot.currency,
    gross_amount: snapshot.gross_amount,
    event_count: snapshot.event_count,
    ledger_hash: snapshot.ledger_hash,
    created_at: snapshot.created_at,
  });
}

export async function dbInsertPaymentHistory(
  row: PaymentHistoryRecord,
): Promise<void> {
  await client().from('invoice_payment_history').insert({
    id: row.id,
    invoice_id: row.invoice_id,
    affiliate_id: row.affiliate_id,
    from_status: row.from_status,
    to_status: row.to_status,
    payment_date: row.payment_date,
    payment_reference: row.payment_reference,
    note: row.note,
    actor_id: asUuidOrNull(row.actor_id),
    created_at: row.created_at,
  });
}

export async function dbListPaymentHistory(
  invoiceId: string,
): Promise<PaymentHistoryRecord[]> {
  try {
    const { data, error } = await client()
      .from('invoice_payment_history')
      .select('*')
      .eq('invoice_id', invoiceId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false });
    if (error || !data) return [];
    return data.map((row) => ({
      id: String(row.id),
      invoice_id: String(row.invoice_id),
      affiliate_id: String(row.affiliate_id),
      from_status: (row.from_status as PaymentHistoryRecord['from_status']) ?? null,
      to_status: row.to_status as PaymentHistoryRecord['to_status'],
      payment_date: row.payment_date == null ? null : String(row.payment_date),
      payment_reference:
        row.payment_reference == null ? null : String(row.payment_reference),
      note: row.note == null ? null : String(row.note),
      actor_id: row.actor_id == null ? null : String(row.actor_id),
      created_at: String(row.created_at),
    }));
  } catch {
    return [];
  }
}

export async function dbListDocuments(
  invoiceId: string,
): Promise<InvoiceDocumentRecord[]> {
  try {
    const { data, error } = await client()
      .from('affiliate_invoice_documents')
      .select('*')
      .eq('invoice_id', invoiceId)
      .order('created_at', { ascending: false });
    if (error || !data) return [];
    return data.map((row) => ({
      id: String(row.id),
      invoice_id: String(row.invoice_id),
      affiliate_id: String(row.affiliate_id),
      storage_path: String(row.storage_path),
      filename: String(row.filename),
      content_type: String(row.content_type),
      byte_size: Number(row.byte_size),
      uploaded_by: row.uploaded_by == null ? null : String(row.uploaded_by),
      created_at: String(row.created_at),
    }));
  } catch {
    return [];
  }
}

export async function dbInsertDocument(
  doc: InvoiceDocumentRecord,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { error } = await client().from('affiliate_invoice_documents').insert({
      id: doc.id,
      invoice_id: doc.invoice_id,
      affiliate_id: doc.affiliate_id,
      storage_path: doc.storage_path,
      filename: doc.filename,
      content_type: doc.content_type,
      byte_size: doc.byte_size,
      uploaded_by: asUuidOrNull(doc.uploaded_by),
      created_at: doc.created_at,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to persist document.',
    };
  }
}
