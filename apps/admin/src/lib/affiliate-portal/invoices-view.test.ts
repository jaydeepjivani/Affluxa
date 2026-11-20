import { describe, expect, it } from 'vitest';
import type { AffiliateInvoiceSummary } from '@affluxa/shared';
import {
  baseFilename,
  canUploadInvoice,
  fileKind,
  fileSize,
  invoiceNeedingUpload,
  invoiceTotals,
  portalInvoiceExplain,
  portalInvoiceStatusLabel,
  portalInvoiceSteps,
  sortInvoices,
} from './invoices-view';

const row = (over: Partial<AffiliateInvoiceSummary>): AffiliateInvoiceSummary => ({
  id: 'x',
  affiliate_id: 'a',
  period_start: '2026-10-01',
  period_end: '2026-10-31',
  currency: 'EUR',
  amount: 100,
  approved_amount: null,
  invoice_status: 'awaiting_upload',
  payment_status: null,
  payment_date: null,
  notes: null,
  has_document: false,
  created_at: '2026-11-01T00:00:00.000Z',
  updated_at: '2026-11-01T00:00:00.000Z',
  ...over,
});

describe('invoices-view', () => {
  it('allows uploads exactly when the service does', () => {
    expect(['draft', 'awaiting_upload', 'uploaded', 'rejected'].every(canUploadInvoice)).toBe(true);
    expect(['under_review', 'approved', 'paid'].some(canUploadInvoice)).toBe(false);
  });

  it('labels statuses for partners', () => {
    expect(portalInvoiceStatusLabel('awaiting_upload')).toBe('Upload needed');
    expect(portalInvoiceStatusLabel('rejected')).toBe('Needs changes');
    expect(portalInvoiceStatusLabel('under_review')).toBe('In review');
  });

  it('builds the four-step progress line', () => {
    expect(portalInvoiceSteps('awaiting_upload').map((s) => s.state)).toEqual(['current', 'todo', 'todo', 'todo']);
    expect(portalInvoiceSteps('under_review').map((s) => s.state)).toEqual(['done', 'current', 'todo', 'todo']);
    expect(portalInvoiceSteps('rejected').map((s) => s.state)).toEqual(['done', 'bad', 'todo', 'todo']);
    expect(portalInvoiceSteps('paid').map((s) => s.state)).toEqual(['done', 'done', 'done', 'done']);
  });

  it('explains the next step', () => {
    expect(portalInvoiceExplain({ invoice_status: 'awaiting_upload', payment_status: null }, '€1.00', null)).toContain('€1.00');
    expect(portalInvoiceExplain({ invoice_status: 'approved', payment_status: 'processing' }, '', null)).toContain('on its way');
    expect(portalInvoiceExplain({ invoice_status: 'paid', payment_status: 'paid' }, '', '15 Oct 2026')).toBe('Paid on 15 Oct 2026.');
  });

  it('sorts newest first and picks the invoice needing an upload', () => {
    const rows = [row({ id: 'old', period_start: '2026-08-01', invoice_status: 'rejected' }), row({ id: 'paid', period_start: '2026-10-01', invoice_status: 'paid' }), row({ id: 'sep', period_start: '2026-09-01' })];
    expect(sortInvoices(rows).map((r) => r.id)).toEqual(['paid', 'sep', 'old']);
    expect(invoiceNeedingUpload(rows)?.id).toBe('sep');
    expect(invoiceNeedingUpload([row({ invoice_status: 'paid' })])).toBeNull();
  });

  it('totals paid, waiting and the last payment', () => {
    const totals = invoiceTotals(
      [
        row({ id: 'p1', invoice_status: 'paid', payment_status: 'paid', amount: 100, approved_amount: 90, payment_date: '2026-10-15' }),
        row({ id: 'p0', invoice_status: 'paid', payment_status: 'paid', amount: 50, payment_date: '2025-12-15' }),
        row({ id: 'w', invoice_status: 'approved', payment_status: 'processing', amount: 40 }),
        row({ id: 'u', invoice_status: 'uploaded', amount: 10 }),
        row({ id: 'n', invoice_status: 'awaiting_upload', amount: 999 }),
      ],
      2026,
    );
    expect(totals.paid).toEqual([{ amount: 90, currency: 'EUR' }]);
    expect(totals.paidCount).toBe(1);
    expect(totals.onItsWay.map((r) => r.amount)).toEqual([40, 10]);
    expect(totals.lastPaid?.id).toBe('p1');
  });

  it('describes files', () => {
    expect(fileKind('application/pdf')).toBe('PDF');
    expect(fileKind('image/jpeg')).toBe('JPG');
    expect(fileKind('application/zip', 'a.zip')).toBe('ZIP');
    expect(fileSize(512)).toBe('512 B');
    expect(fileSize(179200)).toBe('175 KB');
    expect(fileSize(14680064)).toBe('14.0 MB');
    expect(baseFilename('C:\\fakepath\\inv.pdf')).toBe('inv.pdf');
    expect(baseFilename('dir/inv.pdf')).toBe('inv.pdf');
  });
});
