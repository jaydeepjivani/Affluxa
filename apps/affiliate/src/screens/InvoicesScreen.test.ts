import { describe, expect, it } from 'vitest';
import {
  invoiceFinanceFields,
  loadInvoicesScreen,
} from './InvoicesScreen';
import type { AffiliateApiClient } from '../api/client';

const OWN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function mockClient(overrides?: Partial<AffiliateApiClient>): AffiliateApiClient {
  return {
    getDashboard: async () => ({ ok: true, data: {} }),
    getLinks: async () => ({ ok: true, data: {} }),
    generateLink: async () => ({ ok: true, data: {} }),
    getPostbacks: async () => ({ ok: true, data: [] }),
    createPostback: async () => ({ ok: true, data: {} }),
    getPostbackLogs: async () => ({ ok: true, data: [] }),
    getNotifications: async () => ({ ok: true, data: {} }),
    updateNotifications: async () => ({ ok: true, data: {} }),
    getInvoices: async () => ({
      ok: true,
      data: [
        {
          id: 'inv-1',
          affiliate_id: OWN,
          invoice_reference: 'INV-202603-0001',
          period_start: '2026-03-01',
          period_end: '2026-03-31',
          currency: 'USD',
          amount: 20,
          approved_amount: 20,
          invoice_status: 'approved',
          payment_status: 'pending',
          payment_date: null,
          notes: 'Awaiting wire',
          has_document: true,
          created_at: '2026-04-01T00:00:00.000Z',
          updated_at: '2026-04-02T00:00:00.000Z',
        },
      ],
    }),
    getInvoice: async () => ({
      ok: true,
      data: {
        invoice: {
          id: 'inv-1',
          affiliate_id: OWN,
          invoice_reference: 'INV-202603-0001',
          period_start: '2026-03-01',
          period_end: '2026-03-31',
          currency: 'USD',
          amount: 20,
          approved_amount: 20,
          invoice_status: 'approved',
          payment_status: 'pending',
          payment_date: null,
          notes: 'Awaiting wire',
          has_document: true,
          created_at: '2026-04-01T00:00:00.000Z',
          updated_at: '2026-04-02T00:00:00.000Z',
        },
        documents: [],
        payment_history: [],
      },
    }),
    uploadInvoice: async () => ({ ok: true, data: {} }),
    getProfile: async () => ({ ok: true, data: {} }),
    updateProfile: async () => ({ ok: true, data: {} }),
    ...overrides,
  } as AffiliateApiClient;
}

describe('InvoicesScreen', () => {
  it('loads own invoices and detail finance fields', async () => {
    const model = await loadInvoicesScreen(mockClient(), 'inv-1');
    expect(model.error).toBeNull();
    expect(model.invoices).toHaveLength(1);
    expect(model.selected?.invoice.invoice_reference).toBe('INV-202603-0001');
    const fields = invoiceFinanceFields(model.invoices[0]);
    expect(fields.map((f) => f.label)).toEqual([
      'Reference',
      'Period',
      'Amount',
      'Approved amount',
      'Upload status',
      'Payment status',
      'Payment date',
      'Payment note',
    ]);
  });

  it('surfaces API errors without leaking other affiliates', async () => {
    const model = await loadInvoicesScreen(
      mockClient({
        getInvoices: async () => ({
          ok: false,
          error: 'FORBIDDEN',
          status: 403,
        }),
      }),
    );
    expect(model.invoices).toEqual([]);
    expect(model.error).toBe('FORBIDDEN');
  });
});
