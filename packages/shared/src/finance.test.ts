import { describe, expect, it } from 'vitest';
import {
  assertSettlementAmount,
  buildInvoiceStoragePath,
  buildSettlementPeriod,
  businessDateInTimezone,
  canAffiliateUploadInvoice,
  canTransitionInvoiceStatus,
  canTransitionPaymentStatus,
  filterLedgerForPeriod,
  formatInvoiceReference,
  latestLedgerEntriesPerLead,
  ledgerSnapshotHash,
  parseInvoiceStoragePath,
  reconcileInvoiceToLedger,
  roundHalfUp,
  sumLedgerPayouts,
  validateApproveRejectInput,
  validateGenerateInvoicesInput,
  validatePaymentUpdateInput,
  type PayoutLedgerEntry,
} from './finance';
import { FinanceMemoryStore } from './finance-store';

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function entry(
  partial: Partial<PayoutLedgerEntry> & Pick<PayoutLedgerEntry, 'id' | 'event_id' | 'payout' | 'occurred_at'>,
): PayoutLedgerEntry {
  return {
    affiliate_id: A,
    lead_id: null,
    currency: 'USD',
    ...partial,
  };
}

describe('finance period and rounding', () => {
  it('builds calendar month bounds and validates timezone', () => {
    const period = buildSettlementPeriod(2026, 2, 'UTC');
    expect(period.period_start).toBe('2026-02-01');
    expect(period.period_end).toBe('2026-02-28');
    expect(period.label).toBe('2026-02');
    expect(() => buildSettlementPeriod(2026, 13)).toThrow(/month/);
    expect(() => buildSettlementPeriod(2026, 1, 'Not/A_Zone')).toThrow(/timezone/i);
  });

  it('handles leap-year February', () => {
    expect(buildSettlementPeriod(2024, 2).period_end).toBe('2024-02-29');
  });

  it('rounds half-up to settlement precision including classic float traps', () => {
    expect(roundHalfUp(1.225, 2)).toBe(1.23);
    expect(roundHalfUp(1.224, 2)).toBe(1.22);
    expect(roundHalfUp(1.005, 2)).toBe(1.01);
    expect(roundHalfUp(1.015, 2)).toBe(1.02);
    expect(assertSettlementAmount(10.999)).toBe(11);
  });

  it('derives business dates in timezone for period edges', () => {
    // 2026-01-31 23:30 UTC is still Jan 31 in UTC, Feb 1 in Asia/Tokyo.
    const iso = '2026-01-31T23:30:00.000Z';
    expect(businessDateInTimezone(iso, 'UTC')).toBe('2026-01-31');
    expect(businessDateInTimezone(iso, 'Asia/Tokyo')).toBe('2026-02-01');
  });
});

describe('ledger reconciliation', () => {
  it('sums and reconciles payouts; rejects multi-currency mix', () => {
    const entries = [
      entry({ id: '1', event_id: 'e1', payout: 10.1, occurred_at: '2026-03-05T12:00:00Z' }),
      entry({ id: '2', event_id: 'e2', payout: 0.05, occurred_at: '2026-03-20T12:00:00Z' }),
    ];
    const period = buildSettlementPeriod(2026, 3, 'UTC');
    const filtered = filterLedgerForPeriod(entries, A, period, 'USD');
    expect(filtered).toHaveLength(2);
    expect(sumLedgerPayouts(filtered).gross_amount).toBe(10.15);
    expect(reconcileInvoiceToLedger(10.15, filtered).ok).toBe(true);
    expect(reconcileInvoiceToLedger(10.14, filtered).ok).toBe(false);

    expect(() =>
      sumLedgerPayouts([
        ...entries,
        entry({
          id: '3',
          event_id: 'e3',
          payout: 1,
          currency: 'EUR',
          occurred_at: '2026-03-06T12:00:00Z',
        }),
      ]),
    ).toThrow(/currencies/);
  });

  it('keeps the latest payout per lead for settlement', () => {
    const lead = '11111111-1111-4111-8111-111111111111';
    const latest = latestLedgerEntriesPerLead([
      entry({ id: 'a', event_id: 'sold', lead_id: lead, payout: 1, occurred_at: '2026-03-01T00:00:00Z' }),
      entry({ id: 'b', event_id: 'admin', lead_id: lead, payout: 0.75, occurred_at: '2026-03-02T00:00:00Z' }),
      entry({ id: 'c', event_id: 'other', payout: 4, occurred_at: '2026-03-03T00:00:00Z' }),
    ]);
    expect(latest.map((row) => row.event_id).sort()).toEqual(['admin', 'other']);
    expect(sumLedgerPayouts(latest).gross_amount).toBe(4.75);
  });

  it('excludes out-of-period and other-affiliate events', () => {
    const period = buildSettlementPeriod(2026, 3, 'UTC');
    const filtered = filterLedgerForPeriod(
      [
        entry({ id: '1', event_id: 'e1', payout: 5, occurred_at: '2026-03-01T00:00:00Z' }),
        entry({ id: '2', event_id: 'e2', payout: 5, occurred_at: '2026-04-01T00:00:00Z' }),
        entry({
          id: '3',
          event_id: 'e3',
          payout: 5,
          affiliate_id: B,
          occurred_at: '2026-03-15T00:00:00Z',
        }),
      ],
      A,
      period,
    );
    expect(filtered.map((e) => e.event_id)).toEqual(['e1']);
  });

  it('produces stable ledger hashes', () => {
    const a = [
      entry({ id: '1', event_id: 'b', payout: 1, occurred_at: '2026-01-01T00:00:00Z' }),
      entry({ id: '2', event_id: 'a', payout: 1, occurred_at: '2026-01-02T00:00:00Z' }),
    ];
    const b = [...a].reverse();
    expect(ledgerSnapshotHash(a)).toBe(ledgerSnapshotHash(b));
  });
});

describe('state machine and validators', () => {
  it('enforces invoice and payment transitions', () => {
    expect(canTransitionInvoiceStatus('uploaded', 'approved').ok).toBe(false);
    expect(canTransitionInvoiceStatus('under_review', 'approved').ok).toBe(true);
    expect(canTransitionPaymentStatus(null, 'pending').ok).toBe(true);
    expect(canTransitionPaymentStatus(null, 'paid').ok).toBe(false);
    expect(canTransitionPaymentStatus('paid', 'failed').ok).toBe(false);
    expect(canAffiliateUploadInvoice('approved')).toBe(false);
    expect(canAffiliateUploadInvoice('rejected')).toBe(true);
  });

  it('validates generate/approve/payment payloads', () => {
    expect(validateGenerateInvoicesInput({ year: 2026, month: 4 }).ok).toBe(true);
    expect(validateGenerateInvoicesInput({ year: 'x', month: 4 }).ok).toBe(false);
    expect(
      validateApproveRejectInput({ action: 'reject', rejection_reason: 'bad' }).ok,
    ).toBe(true);
    expect(validateApproveRejectInput({ action: 'reject' }).ok).toBe(false);
    expect(
      validatePaymentUpdateInput({
        payment_status: 'paid',
        payment_date: '2026-04-15',
      }).ok,
    ).toBe(true);
    expect(
      validatePaymentUpdateInput({ payment_status: 'paid' }).ok,
    ).toBe(false);
    expect(
      validateApproveRejectInput({
        action: 'approve',
        approved_amount: 9,
        allow_discrepancy: true,
      }).ok,
    ).toBe(false);
  });

  it('formats references and storage paths', () => {
    expect(formatInvoiceReference('2026-04', 7)).toBe('INV-202604-0007');
    expect(buildInvoiceStoragePath(A, 'inv-1', 'a.pdf')).toBe(
      `invoices/${A}/inv-1/a.pdf`,
    );
    expect(parseInvoiceStoragePath(`invoices/${A}/inv-1/a.pdf`).ok).toBe(true);
    expect(parseInvoiceStoragePath('bad/path').ok).toBe(false);
  });
});

describe('FinanceMemoryStore', () => {
  it('generates invoices from ledger, skips duplicates, regenerates drafts', () => {
    const store = new FinanceMemoryStore();
    store.clockIso = '2026-04-10T12:00:00.000Z';
    store.seedLedger([
      entry({ id: '1', event_id: 'e1', payout: 12.5, occurred_at: '2026-03-10T12:00:00Z' }),
      entry({ id: '2', event_id: 'e2', payout: 7.5, occurred_at: '2026-03-18T12:00:00Z' }),
    ]);

    const first = store.generateInvoices({ year: 2026, month: 3 }, 'actor-1');
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.value.created).toHaveLength(1);
    expect(first.value.created[0].amount).toBe(20);
    expect(first.value.created[0].invoice_reference).toMatch(/^INV-202603-/);
    expect(first.value.created[0].invoice_status).toBe('awaiting_upload');

    const dup = store.generateInvoices({ year: 2026, month: 3 }, 'actor-1');
    expect(dup.ok).toBe(true);
    if (!dup.ok) return;
    expect(dup.value.created).toHaveLength(0);
    expect(dup.value.skipped[0].reason).toBe('duplicate_period');

    store.seedLedger([
      entry({ id: '3', event_id: 'e3', payout: 1, occurred_at: '2026-03-20T12:00:00Z' }),
    ]);
    const regen = store.generateInvoices(
      { year: 2026, month: 3, force_regenerate: true },
      'actor-1',
    );
    expect(regen.ok).toBe(true);
    if (!regen.ok) return;
    expect(regen.value.created[0].amount).toBe(21);
    expect(store.reconcileInvoice(regen.value.created[0].id).ok).toBe(true);
  });

  it('blocks cross-affiliate upload and enforces review/payment audit trail', () => {
    const store = new FinanceMemoryStore();
    store.clockIso = '2026-04-10T12:00:00.000Z';
    store.seedAffiliate(A);
    store.seedAffiliate(B);
    store.seedLedger([
      entry({ id: '1', event_id: 'e1', payout: 5, occurred_at: '2026-03-05T00:00:00Z' }),
      entry({
        id: '2',
        event_id: 'e2',
        payout: 3,
        affiliate_id: B,
        occurred_at: '2026-03-05T00:00:00Z',
      }),
    ]);
    const gen = store.generateInvoices({ year: 2026, month: 3 }, 'admin');
    expect(gen.ok).toBe(true);
    if (!gen.ok) return;
    const invA = gen.value.created.find((r) => r.affiliate_id === A)!;
    const invB = gen.value.created.find((r) => r.affiliate_id === B)!;

    const blocked = store.uploadDocument(A, 'user-a', {
      invoice_id: invB.id,
      filename: 'x.pdf',
      content_type: 'application/pdf',
      byte_size: 100,
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error).toBe('FORBIDDEN');

    const uploaded = store.uploadDocument(A, 'user-a', {
      invoice_id: invA.id,
      filename: 'a.pdf',
      content_type: 'application/pdf',
      byte_size: 100,
    });
    expect(uploaded.ok).toBe(true);
    expect(store.getInvoice(invA.id)?.invoice_status).toBe('uploaded');

    const rejected = store.reviewInvoice(invA.id, 'admin', 'reject', {
      rejection_reason: 'Missing tax id',
    });
    expect(rejected.ok).toBe(true);
    expect(store.getInvoice(invA.id)?.invoice_status).toBe('rejected');

    store.uploadDocument(A, 'user-a', {
      invoice_id: invA.id,
      filename: 'a2.pdf',
      content_type: 'application/pdf',
      byte_size: 120,
    });
    const approved = store.reviewInvoice(invA.id, 'admin', 'approve');
    expect(approved.ok).toBe(true);
    expect(store.getInvoice(invA.id)?.payment_status).toBe('pending');

    expect(store.listPaymentHistory(invA.id).some((h) => h.to_status === 'pending')).toBe(
      true,
    );

    const blockedDirectPaid = store.updatePayment(invA.id, 'admin', {
      payment_status: 'paid',
      payment_date: '2026-04-20',
      payment_reference: 'NEFT-1',
      note: 'Settled',
    });
    // pending → paid is allowed; null → paid is not.
    expect(blockedDirectPaid.ok).toBe(true);
    expect(store.getInvoice(invA.id)?.invoice_status).toBe('paid');
    expect(store.audit.some((a) => a.action === 'invoice.approve')).toBe(true);
    expect(store.audit.some((a) => a.action === 'invoice.payment.update')).toBe(
      true,
    );

    const discrepant = store.reviewInvoice(invB.id, 'admin', 'approve', {
      approved_amount: 999,
    });
    // invB still awaiting_upload / not uploaded — transition blocked first
    expect(discrepant.ok).toBe(false);
  });

  it('blocks approve amount discrepancy without explicit allowance', () => {
    const store = new FinanceMemoryStore();
    store.seedLedger([
      entry({ id: '1', event_id: 'e1', payout: 5, occurred_at: '2026-03-05T00:00:00Z' }),
    ]);
    const gen = store.generateInvoices({ year: 2026, month: 3 }, 'admin');
    expect(gen.ok).toBe(true);
    if (!gen.ok) return;
    const id = gen.value.created[0].id;
    store.uploadDocument(A, 'user-a', {
      invoice_id: id,
      filename: 'a.pdf',
      content_type: 'application/pdf',
      byte_size: 10,
    });
    const blocked = store.reviewInvoice(id, 'admin', 'approve', {
      approved_amount: 4,
    });
    expect(blocked.ok).toBe(false);
    const allowed = store.reviewInvoice(id, 'admin', 'approve', {
      approved_amount: 4,
      allow_discrepancy: true,
      discrepancy_reason: 'manual credit note',
    });
    expect(allowed.ok).toBe(true);
  });

  it('isolates affiliate invoice lists and skips zero-ledger by default', () => {
    const store = new FinanceMemoryStore();
    store.seedAffiliate(A);
    store.seedAffiliate(B);
    store.seedLedger([
      entry({ id: '1', event_id: 'e1', payout: 1, occurred_at: '2026-01-05T00:00:00Z' }),
    ]);
    const gen = store.generateInvoices({ year: 2026, month: 1 }, 'admin');
    expect(gen.ok).toBe(true);
    if (!gen.ok) return;
    expect(gen.value.created).toHaveLength(1);
    expect(gen.value.skipped.some((s) => s.reason === 'zero_ledger_events')).toBe(
      true,
    );
    expect(store.listInvoices({ affiliate_id: A }).every((r) => r.affiliate_id === A)).toBe(
      true,
    );
  });
});
