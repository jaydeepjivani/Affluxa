import { beforeEach, describe, expect, it } from 'vitest';
import {
  generateInvoices,
  getAdminInvoice,
  listAdminInvoices,
  listPayments,
  reviewInvoice,
  seedFinanceAffiliateForTests,
  seedFinanceLedgerForTests,
  updateInvoicePayment,
} from './finance-service';
import { resetFinanceRuntimeStoreForTests } from './runtime-store';
import { resetAffiliatePortalStoreForTests } from '@/lib/affiliate-portal/portal-runtime-store';
import { listAffiliateInvoices, uploadAffiliateInvoiceDocument } from '@/lib/affiliate-portal/portal-service';

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ADMIN = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const USER = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

describe('finance-service', () => {
  beforeEach(() => {
    resetFinanceRuntimeStoreForTests();
    resetAffiliatePortalStoreForTests();
    seedFinanceAffiliateForTests(A);
    seedFinanceAffiliateForTests(B);
    seedFinanceLedgerForTests([
      {
        id: '1',
        affiliate_id: A,
        lead_id: null,
        event_id: 'e1',
        payout: 10,
        currency: 'USD',
        occurred_at: '2026-03-10T12:00:00.000Z',
      },
      {
        id: '2',
        affiliate_id: B,
        lead_id: null,
        event_id: 'e2',
        payout: 4.5,
        currency: 'USD',
        occurred_at: '2026-03-12T12:00:00.000Z',
      },
    ]);
  });

  it('generates period invoices that reconcile and isolate affiliates', async () => {
    const generated = await generateInvoices({ year: 2026, month: 3 }, ADMIN);
    expect(generated.ok).toBe(true);
    if (!generated.ok) return;
    expect(generated.value.created).toHaveLength(2);

    const listedA = await listAffiliateInvoices(A);
    expect(listedA.ok).toBe(true);
    if (!listedA.ok) return;
    expect(listedA.value).toHaveLength(1);
    expect(listedA.value[0].amount).toBe(10);
    expect(listedA.value[0].affiliate_id).toBe(A);

    const detail = await getAdminInvoice(generated.value.created[0].id);
    expect(detail.ok).toBe(true);
    if (!detail.ok) return;
    expect(detail.value.reconciliation.ok).toBe(true);
  });

  it('supports upload → approve → pay with history', async () => {
    const generated = await generateInvoices(
      { year: 2026, month: 3, affiliate_ids: [A] },
      ADMIN,
    );
    expect(generated.ok).toBe(true);
    if (!generated.ok) return;
    const invoiceId = generated.value.created[0].id;

    const uploaded = await uploadAffiliateInvoiceDocument(A, USER, {
      invoice_id: invoiceId,
      filename: 'tax.pdf',
      content_type: 'application/pdf',
      byte_size: 2048,
    });
    expect(uploaded.ok).toBe(true);

    const approved = await reviewInvoice(invoiceId, ADMIN, { action: 'approve' });
    expect(approved.ok).toBe(true);
    if (!approved.ok) return;
    expect(approved.value.invoice_status).toBe('approved');

    const paid = await updateInvoicePayment(invoiceId, ADMIN, {
      payment_status: 'paid',
      payment_date: '2026-04-01',
      payment_reference: 'TX-9',
      note: 'Wire sent',
    });
    expect(paid.ok).toBe(true);
    if (!paid.ok) return;
    expect(paid.value.invoice.invoice_status).toBe('paid');

    const payments = await listPayments({ affiliate_id: A });
    expect(payments.ok).toBe(true);
    if (!payments.ok) return;
    expect(payments.value[0].payment_status).toBe('paid');

    const adminList = await listAdminInvoices({ affiliate_id: A });
    expect(adminList.ok).toBe(true);
    if (!adminList.ok) return;
    expect(adminList.value[0].invoice_status).toBe('paid');
  });

  it('rejects cross-affiliate finance access on upload', async () => {
    const generated = await generateInvoices(
      { year: 2026, month: 3, affiliate_ids: [B] },
      ADMIN,
    );
    expect(generated.ok).toBe(true);
    if (!generated.ok) return;
    const invoiceId = generated.value.created[0].id;

    const blocked = await uploadAffiliateInvoiceDocument(A, USER, {
      invoice_id: invoiceId,
      filename: 'x.pdf',
      content_type: 'application/pdf',
      byte_size: 10,
    });
    expect(blocked.ok).toBe(false);
  });
});
