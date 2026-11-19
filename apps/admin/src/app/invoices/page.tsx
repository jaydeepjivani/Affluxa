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
import { listAdminInvoices } from '@/lib/finance/finance-service';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';
import { generateInvoicesAction } from './actions';

type SearchParams = Promise<{
  q?: string;
  affiliate_id?: string;
  invoice_status?: string;
  page?: string;
  pageSize?: string;
  error?: string;
  generated?: string;
  skipped?: string;
}>;

export default async function InvoicesPage({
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
  const result = await listAdminInvoices({
    affiliate_id: params.affiliate_id,
    invoice_status: params.invoice_status,
  });
  const filtered = result.ok
    ? result.value.filter((row) =>
        matchesQuery(row as unknown as Record<string, unknown>, params.q, [
          'invoice_reference',
          'affiliate_id',
          'invoice_status',
          'payment_status',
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
    invoice_status: params.invoice_status,
    pageSize: params.pageSize,
  };
  const now = new Date();
  const defaultYear = now.getUTCFullYear();
  const defaultMonth = now.getUTCMonth() + 1;

  return (
    <AdminShell>
      <PageHeader
        title="Invoices"
        description="Generate monthly settlement statements from the payout ledger, review uploads and approve payouts."
      />

      {params.error ? (
        <p role="alert" style={{ color: 'var(--affluxa-danger, #b42318)' }}>
          {params.error}
        </p>
      ) : null}
      {params.generated != null ? (
        <p>
          Generated {params.generated} invoice(s); skipped {params.skipped ?? 0}{' '}
          duplicate period(s).
        </p>
      ) : null}

      <section style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontFamily: 'var(--affluxa-font-display)' }}>
          Generate monthly invoices
        </h2>
        <form
          action={generateInvoicesAction}
          style={{
            display: 'grid',
            gap: '0.75rem',
            maxWidth: '36rem',
            marginTop: '1rem',
          }}
        >
          <label>
            Year
            <input
              name="year"
              type="number"
              defaultValue={defaultYear}
              required
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label>
            Month
            <input
              name="month"
              type="number"
              min={1}
              max={12}
              defaultValue={defaultMonth}
              required
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label>
            Timezone
            <input
              name="timezone"
              defaultValue="UTC"
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label>
            Currency
            <input
              name="currency"
              defaultValue="USD"
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label>
            Affiliate IDs (optional, comma-separated)
            <input
              name="affiliate_ids"
              placeholder="Leave blank for all known affiliates"
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <input name="force_regenerate" type="checkbox" />
            Force regenerate draft / awaiting_upload amounts
          </label>
          <Button type="submit">Generate</Button>
        </form>
      </section>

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
          {
            name: 'invoice_status',
            label: 'Status',
            type: 'select',
            defaultValue: params.invoice_status ?? '',
            options: [
              { value: '', label: 'All' },
              { value: 'awaiting_upload', label: 'Awaiting upload' },
              { value: 'uploaded', label: 'Uploaded' },
              { value: 'under_review', label: 'Under review' },
              { value: 'approved', label: 'Approved' },
              { value: 'rejected', label: 'Rejected' },
              { value: 'paid', label: 'Paid' },
            ],
          },
        ]}
      />

      {!result.ok ? (
        <p role="alert">{result.error}</p>
      ) : !page || page.items.length === 0 ? (
        <EmptyState
          title="No invoices"
          detail="Generate a settlement period to create invoice records from the payout ledger."
        />
      ) : (
        <>
          <DataTable
            caption="Settlement invoices"
            headers={[
              'Reference',
              'Affiliate',
              'Period',
              'Amount',
              'Status',
              'Payment',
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
                  {row.period_start} → {row.period_end}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  {row.currency} {row.amount.toFixed(2)}
                </td>
                <td style={{ padding: '0.5rem' }}>{row.invoice_status}</td>
                <td style={{ padding: '0.5rem' }}>{row.payment_status ?? '—'}</td>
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
            hrefForPage={tableHrefFactory('/invoices', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
