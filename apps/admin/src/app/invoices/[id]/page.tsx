import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  DataTable,
  EmptyState,
  PageHeader,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { getAdminInvoice } from '@/lib/finance/finance-service';
import { reviewInvoiceAction, updatePaymentAction } from '../actions';

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ error?: string; reviewed?: string }>;

export default async function InvoiceDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('invoices.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const { id } = await params;
  const query = await searchParams;
  const result = await getAdminInvoice(id);
  if (!result.ok) {
    return (
      <AdminShell>
        <PageHeader title="Invoice" description="Not found" />
        <p role="alert">{result.error}</p>
        <Link href="/invoices">Back to invoices</Link>
      </AdminShell>
    );
  }

  const { invoice, documents, payment_history, reconciliation } = result.value;

  return (
    <AdminShell>
      <PageHeader
        title={invoice.invoice_reference ?? 'Invoice'}
        description={`Period ${invoice.period_start} → ${invoice.period_end} (${invoice.timezone ?? 'UTC'})`}
        actions={
          <Link href="/invoices">
            <Button type="button">All invoices</Button>
          </Link>
        }
      />

      {query.error ? (
        <p role="alert" style={{ color: 'var(--affluxa-danger, #b42318)' }}>
          {query.error}
        </p>
      ) : null}
      {query.reviewed ? <p>Review saved.</p> : null}

      <section style={{ marginBottom: '1.5rem' }}>
        <p>
          Affiliate: <code>{invoice.affiliate_id}</code>
        </p>
        <p>
          Amount: {invoice.currency} {invoice.amount.toFixed(2)}
          {invoice.approved_amount != null
            ? ` (approved ${invoice.approved_amount.toFixed(2)})`
            : ''}
        </p>
        <p>
          Status: {invoice.invoice_status} / Payment:{' '}
          {invoice.payment_status ?? '—'}
        </p>
        <p>
          Ledger events: {invoice.ledger_event_count ?? 0}
          {reconciliation.ok
            ? ` · reconciled to ${reconciliation.expected.toFixed(2)}`
            : ` · reconciliation issue: ${reconciliation.error}`}
        </p>
        {invoice.rejection_reason ? (
          <p>Rejection reason: {invoice.rejection_reason}</p>
        ) : null}
        {invoice.notes ? <p>Notes: {invoice.notes}</p> : null}
      </section>

      <section style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontFamily: 'var(--affluxa-font-display)' }}>Review</h2>
        <form
          action={reviewInvoiceAction}
          style={{
            display: 'grid',
            gap: '0.75rem',
            maxWidth: '28rem',
            marginTop: '1rem',
          }}
        >
          <input type="hidden" name="invoice_id" value={invoice.id} />
          <label>
            Action
            <select name="action" defaultValue="approve" required>
              <option value="approve">Approve</option>
              <option value="reject">Reject</option>
            </select>
          </label>
          <label>
            Approved amount (optional)
            <input
              name="approved_amount"
              type="number"
              step="0.01"
              defaultValue={invoice.amount}
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label>
            Rejection reason
            <input
              name="rejection_reason"
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label>
            Notes
            <input
              name="notes"
              defaultValue={invoice.notes ?? ''}
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <input name="allow_discrepancy" type="checkbox" />
            Allow amount discrepancy vs ledger
          </label>
          <label>
            Discrepancy reason
            <input
              name="discrepancy_reason"
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <Button type="submit">Submit review</Button>
        </form>
      </section>

      <section style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontFamily: 'var(--affluxa-font-display)' }}>
          Payment update
        </h2>
        <form
          action={updatePaymentAction}
          style={{
            display: 'grid',
            gap: '0.75rem',
            maxWidth: '28rem',
            marginTop: '1rem',
          }}
        >
          <input type="hidden" name="invoice_id" value={invoice.id} />
          <label>
            Payment status
            <select
              name="payment_status"
              defaultValue={invoice.payment_status ?? 'pending'}
              required
            >
              <option value="pending">Pending</option>
              <option value="processing">Processing</option>
              <option value="paid">Paid</option>
              <option value="failed">Failed</option>
            </select>
          </label>
          <label>
            Payment date
            <input
              name="payment_date"
              type="date"
              defaultValue={invoice.payment_date ?? ''}
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label>
            Payment reference
            <input
              name="payment_reference"
              defaultValue={invoice.payment_reference ?? ''}
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label>
            Note
            <input
              name="note"
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <Button type="submit">Update payment</Button>
        </form>
      </section>

      <section style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontFamily: 'var(--affluxa-font-display)' }}>Documents</h2>
        {documents.length === 0 ? (
          <EmptyState
            title="No documents"
            detail="Affiliate has not uploaded a tax invoice yet."
          />
        ) : (
          <DataTable
            caption="Uploaded invoice documents"
            headers={['Filename', 'Type', 'Size', 'Path']}
          >
            {documents.map((doc) => (
              <tr key={doc.id}>
                <td style={{ padding: '0.5rem' }}>{doc.filename}</td>
                <td style={{ padding: '0.5rem' }}>{doc.content_type}</td>
                <td style={{ padding: '0.5rem' }}>{doc.byte_size}</td>
                <td style={{ padding: '0.5rem' }}>
                  <code>{doc.storage_path}</code>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>

      <section>
        <h2 style={{ fontFamily: 'var(--affluxa-font-display)' }}>
          Payment history
        </h2>
        {payment_history.length === 0 ? (
          <EmptyState title="No payment history" detail="No status changes yet." />
        ) : (
          <DataTable
            caption="Payment status history"
            headers={['When', 'From', 'To', 'Date', 'Reference', 'Note']}
          >
            {payment_history.map((row) => (
              <tr key={row.id}>
                <td style={{ padding: '0.5rem' }}>{row.created_at}</td>
                <td style={{ padding: '0.5rem' }}>{row.from_status ?? '—'}</td>
                <td style={{ padding: '0.5rem' }}>{row.to_status}</td>
                <td style={{ padding: '0.5rem' }}>{row.payment_date ?? '—'}</td>
                <td style={{ padding: '0.5rem' }}>
                  {row.payment_reference ?? '—'}
                </td>
                <td style={{ padding: '0.5rem' }}>{row.note ?? '—'}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>
    </AdminShell>
  );
}
