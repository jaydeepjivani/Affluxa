import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AdminShell,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  PaginationBar,
  TableToolbar,
} from '@affluxa/ui';
import { LEAD_STATUSES, trackingSummary } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listLeads } from '@/lib/leads/lead-service';
import { tableHrefFactory } from '@/lib/table-query';

type SearchParams = Promise<{
  q?: string;
  status?: string;
  region?: string;
  country?: string;
  click_id?: string;
  external_lead_id?: string;
  page?: string;
  pageSize?: string;
}>;

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('leads.read');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const result = await listLeads({
    q: params.q,
    status: params.status as never,
    region: params.region,
    country: params.country,
    click_id: params.click_id,
    external_lead_id: params.external_lead_id,
    page: params.page,
    pageSize: params.pageSize,
  });
  const query = {
    q: params.q,
    status: params.status,
    region: params.region,
    country: params.country,
    click_id: params.click_id,
    external_lead_id: params.external_lead_id,
    pageSize: params.pageSize,
  };

  return (
    <AdminShell>
      <PageHeader
        title="Leads"
        description="Admin-only synchronized lead projections from CI4. Affiliates never see row-level lead data."
      />

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="External ID, click, region"
        pageSize={result.ok ? result.value.pageSize : 25}
        filters={[
          {
            name: 'status',
            label: 'Status',
            type: 'select',
            defaultValue: params.status ?? '',
            options: [
              { value: '', label: 'All' },
              ...LEAD_STATUSES.map((status) => ({
                value: status,
                label: status,
              })),
            ],
          },
          {
            name: 'country',
            label: 'Country',
            defaultValue: params.country ?? '',
            placeholder: 'US',
            width: '4rem',
          },
          {
            name: 'click_id',
            label: 'Click ID',
            defaultValue: params.click_id ?? '',
          },
        ]}
      />

      {!result.ok ? (
        <ErrorState title="Unable to load leads" detail={result.error} />
      ) : result.value.items.length === 0 ? (
        <EmptyState
          title="No synchronized leads"
          detail="Leads appear here after CI4 integration events are ingested (M09)."
        />
      ) : (
        <>
          <DataTable
            caption="Synchronized leads"
            headers={[
              'External ID',
              'Status',
              'Region',
              'Payout',
              'Tracking',
              'Occurred',
              '',
            ]}
          >
            {result.value.items.map((lead) => (
              <tr key={lead.id}>
                <td style={{ padding: '0.5rem' }}>{lead.external_lead_id}</td>
                <td style={{ padding: '0.5rem' }}>{lead.status}</td>
                <td style={{ padding: '0.5rem' }}>
                  {[lead.region, lead.country].filter(Boolean).join(', ') || '—'}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  {lead.payout == null
                    ? '—'
                    : `${lead.payout} ${lead.currency ?? ''}`.trim()}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  {trackingSummary(lead.tracking)}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  {lead.source_occurred_at ?? lead.created_at}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  <Link href={`/leads/${lead.id}`}>Open</Link>
                </td>
              </tr>
            ))}
          </DataTable>
          <PaginationBar
            page={result.value.page}
            totalPages={result.value.totalPages}
            total={result.value.total}
            pageSize={result.value.pageSize}
            hrefForPage={tableHrefFactory('/leads', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
