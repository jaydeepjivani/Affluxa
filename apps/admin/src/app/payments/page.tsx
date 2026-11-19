import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  DataTable,
  EmptyState,
  PageHeader,
  PaginationBar,
  TableToolbar,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { listPayments } from '@/lib/finance/finance-service';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';
import { updatePaymentAction } from '../invoices/actions';

type SearchParams = Promise<{
  q?: string;
  affiliate_id?: string;
  page?: string;
  pageSize?: string;
  error?: string;
  updated?: string;
}>;

export default async function PaymentsPage({
  searchParams,
}: {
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

  const params = await searchParams;
  const result = await listPayments({
    affiliate_id: params.affiliate_id,
  });
  const filtered = result.ok
    ? result.value.filter((row) =>
        matchesQuery(row as unknown as Record<string, unknown>, params.q, [
          'invoice_reference',
          'affiliate_id',
          'invoice_status',
          'payment_status',
          'payment_date',
          'latest_payment_note',
          'currency',
        ]),
      )
    : [];
  const page = result.ok
    ? paginateRows(filtered, { page: params.page, pageSize: params.pageSize })
    : null;
  const query = {
    q: params.q,
    affiliate_id: params.affiliate_id,
    pageSize: params.pageSize,
  };

  return (
    <AdminShell>
      <PageHeader
        title="Payments"
        description="Track payment status, dates, references and history for approved settlements."
      />

      {params.error ? (
        <p role="alert" style={{ color: 'var(--affluxa-danger, #b42318)' }}>
          {params.error}
        </p>
      ) : null}
      {params.updated ? <p>Payment updated.</p> : null}

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="Reference, affiliate, status"
        pageSize={page?.pageSize ?? 25}
        filters={[
          {
            name: 'affiliate_id',
            label: 'Affiliate ID',
            defaultValue: params.affiliate_id ?? '',
          },
        ]}
      />

      <section style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontFamily: 'var(--affluxa-font-display)' }}>
          Quick payment update
        </h2>
        <form
          action={updatePaymentAction}
          style={{
            display: 'grid',
            gap: '0.75rem',
            maxWidth: '32rem',
            marginTop: '1rem',
          }}
        >
          <label>
            Invoice ID
            <input
              name="invoice_id"
              required
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label>
            Payment status
            <select name="payment_status" defaultValue="processing" required>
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
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label>
            Payment reference
            <input
              name="payment_reference"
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
          <Button type="submit">Update</Button>
        </form>
      </section>

      {!result.ok ? (
        <p role="alert">{result.error}</p>
      ) : !page || page.items.length === 0 ? (
        <EmptyState
          title="No payments yet"
          detail="Approve an invoice to begin payment tracking."
        />
      ) : (
        <>
          <DataTable
            caption="Payment records"
            headers={[
              'Reference',
              'Affiliate',
              'Amount',
              'Invoice status',
              'Payment',
              'Date',
              'Note',
              '',
            ]}
          >
            {page.items.map((row) => (
              <tr key={row.id}>
                <td style={{ padding: '0.5rem' }}>
                  {row.invoice_reference ?? row.id.slice(0, 8)}
                </td>
                <td style={{ padding: '0.5rem' }}>{row.affiliate_id.slice(0, 8)}</td>
                <td style={{ padding: '0.5rem' }}>
                  {row.currency}{' '}
                  {(row.approved_amount ?? row.amount).toFixed(2)}
                </td>
                <td style={{ padding: '0.5rem' }}>{row.invoice_status}</td>
                <td style={{ padding: '0.5rem' }}>{row.payment_status ?? '—'}</td>
                <td style={{ padding: '0.5rem' }}>{row.payment_date ?? '—'}</td>
                <td style={{ padding: '0.5rem' }}>
                  {row.latest_payment_note ?? '—'}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  <Link href={`/invoices/${row.id}`}>Open</Link>
                </td>
              </tr>
            ))}
          </DataTable>
          <PaginationBar
            page={page.page}
            totalPages={page.totalPages}
            total={page.total}
            pageSize={page.pageSize}
            hrefForPage={tableHrefFactory('/payments', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
