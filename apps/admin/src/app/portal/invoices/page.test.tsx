import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AffiliateInvoiceSummary } from '@affluxa/shared';
import { PortalInvoicesScreen } from './page';
import type { PortalInvoiceDetailResult } from './invoice-detail';

const AFF = '11111111-1111-4111-8111-111111111111';
const now = '2026-11-20T10:00:00.000Z';
const shell = {
  user: { name: 'Sam de Vries', email: 'sam@example.com' },
  company: { name: 'Northwind Media', detail: '3 active campaigns · EUR' },
  brand: 'Affluxa',
  greeting: 'Good morning, Sam',
};
const noop = async () => {};

const inv = (over: Partial<AffiliateInvoiceSummary> = {}): AffiliateInvoiceSummary => ({
  id: 'i10',
  affiliate_id: AFF,
  invoice_reference: 'INV-202610-0001',
  period_start: '2026-10-01',
  period_end: '2026-10-31',
  timezone: 'UTC',
  currency: 'EUR',
  amount: 4212.5,
  approved_amount: null,
  invoice_status: 'awaiting_upload',
  payment_status: null,
  payment_date: null,
  payment_reference: null,
  notes: null,
  rejection_reason: null,
  has_document: false,
  ledger_event_count: 156,
  created_at: now,
  updated_at: now,
  ...over,
});

const paid = inv({
  id: 'i09',
  invoice_reference: 'INV-202609-0001',
  period_start: '2026-09-01',
  period_end: '2026-09-30',
  amount: 3980.25,
  approved_amount: 3980.25,
  invoice_status: 'paid',
  payment_status: 'paid',
  payment_date: '2026-10-15',
  payment_reference: 'SEPA-2610-0412',
  notes: 'Paid by SEPA transfer',
  has_document: true,
});

const detailOf = (invoice: AffiliateInvoiceSummary, extra: Partial<Extract<PortalInvoiceDetailResult, { ok: true }>['value']> = {}): PortalInvoiceDetailResult => ({
  ok: true,
  value: { invoice, documents: [], payment_history: [], ...extra },
});

function render(props: { rows?: AffiliateInvoiceSummary[]; error?: string; detail?: PortalInvoiceDetailResult | null; query?: Record<string, string> }) {
  return renderToStaticMarkup(
    createElement(PortalInvoicesScreen, {
      shell,
      timezone: 'Europe/Amsterdam',
      now,
      result: props.error ? { ok: false, error: props.error } : { ok: true, value: props.rows ?? [] },
      detail: props.detail ?? null,
      query: props.query ?? {},
      actions: { upload: noop },
    }),
  );
}

describe('/portal/invoices', () => {
  it('renders the canonical copy, the upload-needed card and the upload form fields', () => {
    const html = render({ rows: [paid, inv()], detail: detailOf(inv()) });
    expect(html).toContain('<h1');
    expect(html).toContain('Your settlement periods, approved amounts, upload status, payment status/date/notes. Documents are private to you and admins.');
    expect(html).toContain('Upload your tax invoice for Oct 2026');
    expect(html).toContain('€4,212.50');
    expect(html).toContain('INV-202610-0001');
    expect(html).toContain('Copy reference');
    for (const name of ['invoice_id', 'filename', 'content_type', 'byte_size']) expect(html).toContain(`name="${name}"`);
    // The file input sends no bytes: it has no name.
    expect(html).toMatch(/<input type="file" accept="application\/pdf,image\/png,image\/jpeg"(?![^>]*name=)[^>]*>/);
    expect(html).toContain('PDF, PNG or JPG · up to 10 MB');
    // One upload form only (the selected invoice is the action invoice).
    expect(html.match(/name="invoice_id"/g)).toHaveLength(1);
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('href="/portal/invoices"');
  });

  it('lists settlement periods with partner-facing statuses, KPIs and links to each invoice', () => {
    const html = render({ rows: [inv(), paid], detail: detailOf(inv()) });
    expect(html).toContain('Settlement periods');
    expect(html).toContain('Sep 2026');
    expect(html).toContain('Upload needed');
    expect(html).toContain('Paid on 15 Oct 2026');
    expect(html).toContain('href="/portal/invoices?invoice=i09#invoice-detail"');
    expect(html).toContain('Paid in 2026');
    expect(html).toContain('€3,980.25');
    expect(html).toContain('SEPA-2610-0412');
  });

  it('shows the rejection reason and a re-upload path', () => {
    const rejected = inv({ invoice_status: 'rejected', has_document: true, rejection_reason: 'VAT number is missing.' });
    const html = render({ rows: [rejected], detail: detailOf(rejected) });
    expect(html).toContain('Please upload a corrected invoice for Oct 2026');
    expect(html).toContain('What to fix:');
    expect(html).toContain('VAT number is missing.');
    expect(html).toContain('Rejection reason:');
    expect(html).toContain('Drop a corrected invoice here');
  });

  it('shows documents and payment history for the selected invoice, without an upload once paid', () => {
    const html = render({
      rows: [paid],
      detail: detailOf(paid, {
        documents: [
          { id: 'd1', invoice_id: 'i09', affiliate_id: AFF, storage_path: `invoices/${AFF}/i09/nw-2026-09.pdf`, filename: 'nw-2026-09.pdf', content_type: 'application/pdf', byte_size: 179200, uploaded_by: 'u1', created_at: '2026-10-03T09:00:00.000Z' },
        ],
        payment_history: [
          { id: 'h1', invoice_id: 'i09', affiliate_id: AFF, from_status: 'processing', to_status: 'paid', payment_date: '2026-10-15', payment_reference: 'SEPA-2610-0412', note: 'Settled', actor_id: 'a1', created_at: '2026-10-15T10:00:00.000Z' },
        ],
      }),
    });
    expect(html).toContain('nw-2026-09.pdf');
    expect(html).toContain('175 KB');
    expect(html).not.toContain('invoices/'); // storage paths stay server-side
    expect(html).toContain('Payment history');
    expect(html).toContain('Ref SEPA-2610-0412');
    expect(html).toContain('Settled');
    expect(html).toContain('Paid on 15 Oct 2026.');
    for (const label of ['Reference', 'Period', 'Amount', 'Approved amount', 'Upload status', 'Payment status', 'Payment date', 'Payment note']) expect(html).toContain(`<dt>${label}</dt>`);
    expect(html).not.toContain('name="invoice_id"');
    expect(html).not.toContain('type="file"');
  });

  it('does not offer an upload while in review', () => {
    const review = inv({ invoice_status: 'under_review', has_document: true });
    const html = render({ rows: [review], detail: detailOf(review) });
    expect(html).toContain('In review');
    expect(html).toContain('Affluxa is checking your invoice against the statement.');
    expect(html).not.toContain('type="file"');
  });

  it('shows banners from the upload action', () => {
    expect(render({ rows: [inv()], query: { uploaded: '1' } })).toContain('Invoice uploaded.');
    const html = render({ rows: [inv()], query: { error: 'content_type must be application/pdf, image/png, or image/jpeg.' } });
    expect(html).toContain('Couldn&#x27;t upload.');
    expect(html).toContain('content_type must be application/pdf, image/png, or image/jpeg.');
  });

  it('renders empty, error and not-found states', () => {
    expect(render({ rows: [] })).toContain('No invoices yet');
    const error = render({ error: 'boom' });
    expect(error).toContain('We couldn&#x27;t load your invoices');
    expect(error).toContain('boom');
    const missing = render({ rows: [inv()], detail: { ok: false, error: 'Invoice not found.', status: 404 } });
    expect(missing).toContain('Invoice not found');
    const forbidden = render({ rows: [inv()], detail: { ok: false, error: 'FORBIDDEN', status: 403 } });
    expect(forbidden).toContain('You can only open your own invoices.');
  });

  it('never renders lead data', () => {
    const html = render({ rows: [inv(), paid], detail: detailOf(paid) });
    expect(html.toLowerCase()).not.toMatch(/lead_id|customer|phone|email@|\/leads/);
  });
});
