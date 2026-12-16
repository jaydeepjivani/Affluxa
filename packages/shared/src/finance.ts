/**
 * M07 — Invoice & payment domain rules.
 * Settlement precision, period bounds, state machine, ledger reconciliation.
 */

import type { InvoiceStatus, PaymentStatus } from './affiliate-invoices';
import { INVOICE_STATUSES, PAYMENT_STATUSES } from './affiliate-invoices';

/** Canonical settlement scale (matches lead_payout_history numeric(12,2)). ADR-034 */
export const SETTLEMENT_DECIMAL_PLACES = 2;

/** Storage scale for invoice amount columns (numeric(18,4)). */
export const INVOICE_STORAGE_DECIMAL_PLACES = 4;

export type SettlementPeriod = {
  year: number;
  month: number; // 1–12
  timezone: string;
  period_start: string; // YYYY-MM-DD
  period_end: string; // YYYY-MM-DD
  label: string; // YYYY-MM
};

export type PayoutLedgerEntry = {
  id: string;
  affiliate_id: string;
  lead_id: string | null;
  event_id: string;
  payout: number;
  currency: string;
  occurred_at: string; // ISO timestamptz
};

export type InvoiceRecord = {
  id: string;
  invoice_reference: string;
  affiliate_id: string;
  period_start: string;
  period_end: string;
  timezone: string;
  currency: string;
  /** Rounded settlement amount (2 dp). */
  amount: number;
  approved_amount: number | null;
  invoice_status: InvoiceStatus;
  payment_status: PaymentStatus | null;
  payment_date: string | null;
  payment_reference: string | null;
  notes: string | null;
  rejection_reason: string | null;
  has_document: boolean;
  ledger_event_count: number;
  generated_by: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type InvoiceDocumentRecord = {
  id: string;
  invoice_id: string;
  affiliate_id: string;
  storage_path: string;
  filename: string;
  content_type: string;
  byte_size: number;
  uploaded_by: string | null;
  created_at: string;
};

export type PaymentHistoryRecord = {
  id: string;
  invoice_id: string;
  affiliate_id: string;
  from_status: PaymentStatus | null;
  to_status: PaymentStatus;
  payment_date: string | null;
  payment_reference: string | null;
  note: string | null;
  actor_id: string | null;
  created_at: string;
};

export type PayoutSnapshotRecord = {
  id: string;
  invoice_id: string;
  affiliate_id: string;
  period_start: string;
  period_end: string;
  currency: string;
  gross_amount: number;
  event_count: number;
  ledger_hash: string;
  created_at: string;
};

export type SettlementPreview = {
  affiliate_id: string;
  period: SettlementPeriod;
  currency: string;
  gross_amount: number;
  event_count: number;
  existing_invoice_id: string | null;
  existing_invoice_status: InvoiceStatus | null;
};

export type GenerateInvoicesInput = {
  year: number;
  month: number;
  timezone?: string;
  currency?: string;
  affiliate_ids?: string[];
  /** Only regenerates draft/awaiting_upload; otherwise duplicate period is skipped. */
  force_regenerate?: boolean;
  /** Include affiliates with zero ledger events (default false). */
  include_zero?: boolean;
};

export type InvoiceStatusTransition =
  | { ok: true; next: InvoiceStatus }
  | { ok: false; error: string };

export type PaymentStatusTransition =
  | { ok: true; next: PaymentStatus }
  | { ok: false; error: string };

const INVOICE_TRANSITIONS: Record<InvoiceStatus, readonly InvoiceStatus[]> = {
  draft: ['awaiting_upload'],
  awaiting_upload: ['uploaded'],
  uploaded: ['under_review'],
  under_review: ['approved', 'rejected'],
  approved: ['paid'],
  rejected: ['uploaded'],
  paid: [],
};

const PAYMENT_TRANSITIONS: Record<
  PaymentStatus | 'null',
  readonly PaymentStatus[]
> = {
  null: ['pending', 'processing'],
  pending: ['processing', 'paid', 'failed'],
  processing: ['paid', 'failed', 'pending'],
  paid: [],
  failed: ['pending', 'processing'],
};

/**
 * Half-up rounding to `places` decimal digits.
 * Uses decimal exponent strings to avoid IEEE binary float half-up failures
 * (e.g. 1.005 * 100 === 100.4999… under IEEE754).
 */
export function roundHalfUp(value: number, places = SETTLEMENT_DECIMAL_PLACES): number {
  if (!Number.isFinite(value)) {
    throw new Error('Amount must be a finite number.');
  }
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  const shifted = Number(`${abs}e${places}`);
  const rounded = Math.round(shifted);
  return sign * Number(`${rounded}e-${places}`);
}

export function assertSettlementAmount(value: number): number {
  const rounded = roundHalfUp(value, SETTLEMENT_DECIMAL_PLACES);
  if (rounded < 0) {
    throw new Error('Settlement amount cannot be negative.');
  }
  return rounded;
}

/** Calendar month bounds in the given IANA timezone (ADR-035). */
export function buildSettlementPeriod(
  year: number,
  month: number,
  timezone = 'UTC',
): SettlementPeriod {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new Error('year must be an integer between 2000 and 2100.');
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error('month must be an integer between 1 and 12.');
  }
  if (!timezone || typeof timezone !== 'string') {
    throw new Error('timezone is required.');
  }

  const period_start = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDay = daysInMonth(year, month);
  const period_end = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  const label = `${year}-${String(month).padStart(2, '0')}`;

  // Validate timezone by attempting a format; invalid TZ throws in engines that enforce it.
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date());
  } catch {
    throw new Error(`Invalid IANA timezone: ${timezone}`);
  }

  return { year, month, timezone, period_start, period_end, label };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Convert an ISO timestamptz into a calendar YYYY-MM-DD in `timezone`.
 */
export function businessDateInTimezone(iso: string, timezone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid occurred_at timestamp.');
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  if (!year || !month || !day) {
    throw new Error('Failed to derive business date.');
  }
  return `${year}-${month}-${day}`;
}

export function isDateInPeriod(
  businessDate: string,
  period: SettlementPeriod,
): boolean {
  return businessDate >= period.period_start && businessDate <= period.period_end;
}

export function filterLedgerForPeriod(
  entries: readonly PayoutLedgerEntry[],
  affiliateId: string,
  period: SettlementPeriod,
  currency?: string,
): PayoutLedgerEntry[] {
  return entries.filter((entry) => {
    if (entry.affiliate_id !== affiliateId) return false;
    if (currency && entry.currency.toUpperCase() !== currency.toUpperCase()) {
      return false;
    }
    const businessDate = businessDateInTimezone(entry.occurred_at, period.timezone);
    return isDateInPeriod(businessDate, period);
  });
}

export function sumLedgerPayouts(entries: readonly PayoutLedgerEntry[]): {
  gross_amount: number;
  event_count: number;
  currency: string | null;
} {
  let total = 0;
  let currency: string | null = null;
  for (const entry of entries) {
    if (currency === null) currency = entry.currency.toUpperCase();
    else if (currency !== entry.currency.toUpperCase()) {
      throw new Error('Ledger entries span multiple currencies; split by currency.');
    }
    total += entry.payout;
  }
  return {
    gross_amount: assertSettlementAmount(total),
    event_count: entries.length,
    currency,
  };
}

/**
 * One payable amount per lead: a later payout history row replaces earlier ones.
 * Rows with no lead id stay as their own events.
 */
export function latestLedgerEntriesPerLead(entries: readonly PayoutLedgerEntry[]): PayoutLedgerEntry[] {
  const latest = new Map<string, PayoutLedgerEntry>();
  const unbound: PayoutLedgerEntry[] = [];
  const ordered = [...entries].sort((a, b) => {
    const time = Date.parse(a.occurred_at) - Date.parse(b.occurred_at);
    if (time !== 0) return time;
    return a.id.localeCompare(b.id);
  });
  for (const entry of ordered) {
    if (!entry.lead_id) {
      unbound.push(entry);
      continue;
    }
    latest.set(entry.lead_id, entry);
  }
  return [...latest.values(), ...unbound];
}

/**
 * Stable snapshot digest of ledger events (id + amount + currency).
 * Prefer SHA-256 when Node crypto is available; fall back to FNV-1a for
 * non-Node runtimes (Expo) with an explicit prefix.
 */
export function ledgerSnapshotHash(entries: readonly PayoutLedgerEntry[]): string {
  const material = entries
    .map(
      (e) =>
        `${e.event_id}:${assertSettlementAmount(e.payout)}:${e.currency.toUpperCase()}`,
    )
    .sort()
    .join('|');
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createHash } = require('node:crypto') as typeof import('node:crypto');
    return `sha256_${createHash('sha256').update(material).digest('hex')}`;
  } catch {
    let hash = 2166136261;
    for (let i = 0; i < material.length; i += 1) {
      hash ^= material.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `fnv1a_${entries.length}_${(hash >>> 0).toString(16).padStart(8, '0')}`;
  }
}

export function reconcileInvoiceToLedger(
  invoiceAmount: number,
  ledgerEntries: readonly PayoutLedgerEntry[],
): { ok: true; expected: number } | { ok: false; error: string; expected: number } {
  const { gross_amount } = sumLedgerPayouts(ledgerEntries);
  const amount = assertSettlementAmount(invoiceAmount);
  if (amount !== gross_amount) {
    return {
      ok: false,
      error: `Invoice amount ${amount} does not reconcile to ledger ${gross_amount}.`,
      expected: gross_amount,
    };
  }
  return { ok: true, expected: gross_amount };
}

/**
 * Unique invoice reference: INV-YYYYMM-<zero-padded sequence>.
 * Sequence is caller-owned (per period globally or per affiliate).
 */
export function formatInvoiceReference(
  periodLabel: string,
  sequence: number,
): string {
  if (!/^\d{4}-\d{2}$/.test(periodLabel)) {
    throw new Error('periodLabel must be YYYY-MM.');
  }
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 999999) {
    throw new Error('sequence must be an integer between 1 and 999999.');
  }
  const compact = periodLabel.replace('-', '');
  return `INV-${compact}-${String(sequence).padStart(4, '0')}`;
}

export function canTransitionInvoiceStatus(
  from: InvoiceStatus,
  to: InvoiceStatus,
): InvoiceStatusTransition {
  if (!(INVOICE_STATUSES as readonly string[]).includes(from)) {
    return { ok: false, error: `Unknown invoice status: ${from}` };
  }
  if (!(INVOICE_STATUSES as readonly string[]).includes(to)) {
    return { ok: false, error: `Unknown invoice status: ${to}` };
  }
  if (from === to) return { ok: true, next: to };
  const allowed = INVOICE_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    return {
      ok: false,
      error: `Cannot transition invoice from ${from} to ${to}.`,
    };
  }
  return { ok: true, next: to };
}

export function canTransitionPaymentStatus(
  from: PaymentStatus | null,
  to: PaymentStatus,
): PaymentStatusTransition {
  if (!(PAYMENT_STATUSES as readonly string[]).includes(to)) {
    return { ok: false, error: `Unknown payment status: ${to}` };
  }
  const key = (from ?? 'null') as PaymentStatus | 'null';
  const allowed = PAYMENT_TRANSITIONS[key];
  if (!allowed.includes(to)) {
    return {
      ok: false,
      error: `Cannot transition payment from ${from ?? 'null'} to ${to}.`,
    };
  }
  return { ok: true, next: to };
}

/** Affiliate may upload when status allows replacing/submitting a document. */
export function canAffiliateUploadInvoice(status: InvoiceStatus): boolean {
  return (
    status === 'awaiting_upload' ||
    status === 'rejected' ||
    status === 'uploaded' ||
    status === 'draft'
  );
}

export function invoiceStatusAfterUpload(current: InvoiceStatus): InvoiceStatus {
  if (current === 'under_review') return 'under_review';
  if (current === 'approved' || current === 'paid') {
    throw new Error('Cannot upload document for an approved/paid invoice.');
  }
  return 'uploaded';
}

export function validateApproveRejectInput(input: unknown):
  | {
      ok: true;
      value: {
        action: 'approve' | 'reject';
        approved_amount?: number;
        rejection_reason?: string;
        notes?: string | null;
        allow_discrepancy?: boolean;
        discrepancy_reason?: string;
      };
    }
  | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const action = String(data.action ?? '').trim();
  if (action !== 'approve' && action !== 'reject') {
    return { ok: false, error: 'action must be approve or reject.' };
  }
  if (action === 'reject') {
    const rejection_reason = String(data.rejection_reason ?? '').trim();
    if (!rejection_reason) {
      return { ok: false, error: 'rejection_reason is required when rejecting.' };
    }
    return {
      ok: true,
      value: {
        action,
        rejection_reason,
        notes: data.notes == null ? null : String(data.notes),
      },
    };
  }
  let approved_amount: number | undefined;
  if (data.approved_amount != null && String(data.approved_amount).trim() !== '') {
    const n = Number(data.approved_amount);
    if (!Number.isFinite(n) || n < 0) {
      return { ok: false, error: 'approved_amount must be a non-negative number.' };
    }
    approved_amount = assertSettlementAmount(n);
  }
  const allow_discrepancy = Boolean(data.allow_discrepancy);
  const discrepancy_reason = String(data.discrepancy_reason ?? '').trim();
  if (allow_discrepancy && !discrepancy_reason) {
    return {
      ok: false,
      error: 'discrepancy_reason is required when allow_discrepancy is set.',
    };
  }
  return {
    ok: true,
    value: {
      action,
      approved_amount,
      notes: data.notes == null ? null : String(data.notes),
      allow_discrepancy,
      discrepancy_reason: discrepancy_reason || undefined,
    },
  };
}

export function validatePaymentUpdateInput(input: unknown):
  | {
      ok: true;
      value: {
        payment_status: PaymentStatus;
        payment_date: string | null;
        payment_reference: string | null;
        note: string | null;
      };
    }
  | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const payment_status = String(data.payment_status ?? '').trim() as PaymentStatus;
  if (!(PAYMENT_STATUSES as readonly string[]).includes(payment_status)) {
    return {
      ok: false,
      error: `payment_status must be one of: ${PAYMENT_STATUSES.join(', ')}.`,
    };
  }
  let payment_date: string | null = null;
  if (data.payment_date != null && String(data.payment_date).trim() !== '') {
    payment_date = String(data.payment_date).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payment_date)) {
      return { ok: false, error: 'payment_date must be YYYY-MM-DD.' };
    }
  }
  if (payment_status === 'paid' && !payment_date) {
    return { ok: false, error: 'payment_date is required when marking paid.' };
  }
  return {
    ok: true,
    value: {
      payment_status,
      payment_date,
      payment_reference:
        data.payment_reference == null
          ? null
          : String(data.payment_reference).trim() || null,
      note: data.note == null ? null : String(data.note).trim() || null,
    },
  };
}

export function validateGenerateInvoicesInput(input: unknown):
  | { ok: true; value: GenerateInvoicesInput }
  | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const year = Number(data.year);
  const month = Number(data.month);
  if (!Number.isInteger(year) || !Number.isInteger(month)) {
    return { ok: false, error: 'year and month must be integers.' };
  }
  try {
    buildSettlementPeriod(
      year,
      month,
      data.timezone ? String(data.timezone) : 'UTC',
    );
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Invalid period.',
    };
  }
  let affiliate_ids: string[] | undefined;
  if (data.affiliate_ids != null) {
    if (!Array.isArray(data.affiliate_ids)) {
      return { ok: false, error: 'affiliate_ids must be an array of UUIDs.' };
    }
    affiliate_ids = data.affiliate_ids.map((id) => String(id));
    if (affiliate_ids.some((id) => !id)) {
      return { ok: false, error: 'affiliate_ids must be non-empty strings.' };
    }
  }
  return {
    ok: true,
    value: {
      year,
      month,
      timezone: data.timezone ? String(data.timezone) : undefined,
      currency: data.currency ? String(data.currency).toUpperCase() : undefined,
      affiliate_ids,
      force_regenerate: Boolean(data.force_regenerate),
      include_zero: Boolean(data.include_zero),
    },
  };
}

/** Private storage path: invoices/{affiliate_id}/{invoice_id}/{filename} */
export function buildInvoiceStoragePath(
  affiliateId: string,
  invoiceId: string,
  filename: string,
): string {
  if (!affiliateId || !invoiceId) {
    throw new Error('affiliateId and invoiceId are required.');
  }
  if (!filename || filename.includes('/') || filename.includes('\\')) {
    throw new Error('filename must be a basename without path separators.');
  }
  return `invoices/${affiliateId}/${invoiceId}/${filename}`;
}

export function parseInvoiceStoragePath(path: string): {
  ok: true;
  affiliate_id: string;
  invoice_id: string;
  filename: string;
} | { ok: false; error: string } {
  const parts = path.split('/');
  if (parts.length !== 4 || parts[0] !== 'invoices') {
    return { ok: false, error: 'Invalid invoice storage path.' };
  }
  return {
    ok: true,
    affiliate_id: parts[1],
    invoice_id: parts[2],
    filename: parts[3],
  };
}
