import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AffiliateInvoiceSummary } from '@affluxa/shared';
import { InvoicesListScreen } from './page';
import { InvoiceDetailScreen } from './[id]/page';
import { PaymentsScreen } from '../payments/page';

const user = { name: 'Ada Lovelace', detail: 'admin' };
const AFF = '11111111-1111-4111-8111-111111111111';
const now = '2026-11-20T10:00:00.000Z';
const inv = (over: Partial<AffiliateInvoiceSummary> = {}): AffiliateInvoiceSummary => ({
  id: '22222222-2222-4222-8222-222222222222',
  affiliate_id: AFF,
  invoice_reference: 'INV-202610-0001',
  period_start: '2026-10-01',
  period_end: '2026-10-31',
  timezone: 'UTC',
  currency: 'EUR',
  amount: 1200,
  approved_amount: null,
  invoice_status: 'uploaded',
  payment_status: null,
  payment_date: null,
  payment_reference: null,
  notes: null,
  rejection_reason: null,
  has_document: true,
  ledger_event_count: 12,
  created_at: now,
  updated_at: now,
  ...over,
});
const noop = async () => {};
const affiliates = [{ id: AFF, name: 'Northwind Media' }];

describe('invoices list', () => {
  const list = (params: Record<string, string>, rows: AffiliateInvoiceSummary[]) =>
    renderToStaticMarkup(
      createElement(InvoicesListScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'UTC',
        now,
        params,
        result: { ok: true, value: rows },
        countRows: rows,
        affiliates,
        timezones: ['UTC'],
        actions: { generate: noop, preview: async () => ({ ok: true as const, rows: [] }) },
      }),
    );

  it('renders invoices, KPIs, tabs, periods and the generate form', () => {
    const html = list({}, [inv(), inv({ id: 'b', invoice_status: 'approved', approved_amount: 1100, payment_status: 'pending' })]);
    expect(html).toContain('INV-202610-0001');
    expect(html).toContain('Northwind Media');
    expect(html).toContain('€1,200.00');
    expect(html).toContain('approved €1,100.00');
    expect(html).toContain('To review');
    expect(html).toContain('href="/invoices?invoice_status=under_review"');
    expect(html).toContain('href="/invoices?period=2026-10"');
    for (const name of ['q', 'affiliate_id', 'pageSize', 'year', 'month', 'timezone', 'currency', 'affiliate_ids', 'force_regenerate']) expect(html).toContain(`name="${name}"`);
  });

  it('keeps banners and states', () => {
    expect(list({ generated: '2', skipped: '1' }, [inv()])).toContain('Generated 2 invoice(s); skipped 1 duplicate period(s).');
    expect(list({ error: 'bad month' }, [inv()])).toContain('bad month');
    expect(list({}, [])).toContain('No invoices');
    expect(list({ period: '2025-01' }, [inv()])).toContain('No invoices match these filters');
  });

  it('falls back to a typed affiliate ID filter when names are unavailable', () => {
    const html = renderToStaticMarkup(
      createElement(InvoicesListScreen, {
        user, brand: 'AFFLUXA', timezone: 'UTC', now, params: {}, result: { ok: true, value: [inv()] }, countRows: [inv()], affiliates: [], timezones: [],
        actions: { generate: noop, preview: async () => ({ ok: true as const, rows: [] }) },
      }),
    );
    expect(html).toContain('<span>Affiliate ID</span>');
    expect(html).toContain('placeholder="UUID" name="affiliate_id"');
  });
});

describe('invoice detail', () => {
  const detail = (invoice: AffiliateInvoiceSummary, query: Record<string, string> = {}) =>
    renderToStaticMarkup(
      createElement(InvoiceDetailScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'UTC',
        affiliateName: 'Northwind Media',
        query,
        actions: { review: noop, payment: noop },
        result: {
          ok: true,
          value: {
            invoice,
            documents: [{ id: 'd', invoice_id: invoice.id, affiliate_id: AFF, storage_path: 'inv/a.pdf', filename: 'tax-invoice.pdf', content_type: 'application/pdf', byte_size: 48000, uploaded_by: null, created_at: now }],
            payment_history: [],
            reconciliation: { ok: true, expected: 1200, event_count: 12 },
          },
        },
      }),
    );

  it('shows review for uploaded invoices with the same fields', () => {
    const html = detail(inv());
    expect(html).toContain('Period 2026-10-01 → 2026-10-31 (UTC)');
    expect(html).toContain('Reconciled');
    expect(html).toContain('tax-invoice.pdf');
    for (const name of ['invoice_id', 'action', 'approved_amount', 'allow_discrepancy', 'notes']) expect(html).toContain(`name="${name}"`);
    expect(html).toContain('No payment history');
  });

  it('shows payment update only for approved invoices, with valid next statuses', () => {
    const html = detail(inv({ invoice_status: 'approved', payment_status: 'pending', approved_amount: 1200 }));
    for (const name of ['payment_status', 'payment_date', 'payment_reference', 'note']) expect(html).toContain(`name="${name}"`);
    expect(html).toContain('value="processing"');
    expect(html).not.toContain('value="pending"');
    expect(detail(inv({ invoice_status: 'paid', payment_status: 'paid', payment_date: '2026-11-05' }))).toContain('Paid is final');
    expect(detail(inv({ invoice_status: 'awaiting_upload', has_document: false }))).toContain('Waiting for the affiliate');
    expect(detail(inv(), { reviewed: '1' })).toContain('Review saved.');
    const missing = renderToStaticMarkup(
      createElement(InvoiceDetailScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', affiliateName: null, query: {}, actions: { review: noop, payment: noop }, result: { ok: false, error: 'Invoice not found.' } }),
    );
    expect(missing).toContain('Invoice not found.');
    expect(missing).toContain('href="/invoices"');
  });
});

describe('payments', () => {
  const screen = (params: Record<string, string>, rows: AffiliateInvoiceSummary[]) =>
    renderToStaticMarkup(
      createElement(PaymentsScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'UTC',
        params,
        affiliates,
        result: { ok: true, value: rows.map((r) => ({ ...r, latest_payment_note: 'SEPA run' })) },
        actions: { update: noop, batch: noop, history: async () => ({ ok: true as const, items: [] }) },
      }),
    );
  const approved = inv({ invoice_status: 'approved', payment_status: 'pending', approved_amount: 1100 });
  const failedPay = inv({ id: 'c', invoice_status: 'approved', payment_status: 'failed', approved_amount: 50 });

  it('renders payments with KPIs, tabs, failed callout and selectable rows', () => {
    const html = screen({}, [approved, failedPay]);
    expect(html).toContain('€1,100.00');
    expect(html).toContain('SEPA run');
    expect(html).toContain('1 failed payment');
    expect(html).toContain('href="/payments?payment_status=processing"');
    expect(html).toContain('aria-label="Select INV-202610-0001"');
    expect(html).toContain('name="affiliate_id"');
  });

  it('keeps banners, filters and states', () => {
    expect(screen({ updated: '1' }, [approved])).toContain('Payment updated.');
    expect(screen({ updated: '3', skipped: '1', skip_reason: 'nope' }, [approved])).toContain('Skipped 1 (nope).');
    expect(screen({ error: 'payment_date is required when marking paid.' }, [approved])).toContain('payment_date is required');
    expect(screen({}, [])).toContain('No payments yet');
    expect(screen({ payment_status: 'paid' }, [approved])).toContain('No payments match these filters');
  });
});
