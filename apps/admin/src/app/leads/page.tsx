import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
} from '@affluxa/ui';
import { LEAD_STATUSES, trackingSummary } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listLeads } from '@/lib/leads/lead-service';

type SearchParams = Promise<{
  q?: string;
  status?: string;
  region?: string;
  country?: string;
  click_id?: string;
  external_lead_id?: string;
  page?: string;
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
  });

  return (
    <AdminShell>
      <PageHeader
        title="Leads"
        description="Admin-only synchronized lead projections from CI4. Affiliates never see row-level lead data."
      />

      <form
        method="get"
        style={{
          display: 'flex',
          gap: '0.75rem',
          flexWrap: 'wrap',
          marginBottom: '1rem',
        }}
      >
        <label>
          Search
          <input
            name="q"
            defaultValue={params.q ?? ''}
            placeholder="External ID, click, region"
            style={{ display: 'block', marginTop: '0.25rem', minWidth: '16rem' }}
          />
        </label>
        <label>
          Status
          <select
            name="status"
            defaultValue={params.status ?? ''}
            style={{ display: 'block', marginTop: '0.25rem' }}
          >
            <option value="">All</option>
            {LEAD_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>
        <label>
          Country
          <input
            name="country"
            defaultValue={params.country ?? ''}
            placeholder="US"
            style={{ display: 'block', marginTop: '0.25rem', width: '4rem' }}
          />
        </label>
        <label>
          Click ID
          <input
            name="click_id"
            defaultValue={params.click_id ?? ''}
            style={{ display: 'block', marginTop: '0.25rem', minWidth: '10rem' }}
          />
        </label>
        <div style={{ alignSelf: 'end' }}>
          <Button type="submit">Filter</Button>
        </div>
      </form>

      {!result.ok ? (
        <ErrorState title="Unable to load leads" detail={result.error} />
      ) : result.value.items.length === 0 ? (
        <EmptyState
          title="No synchronized leads"
          detail="Leads appear here after CI4 integration events are ingested (M09)."
        />
      ) : (
        <>
          <p style={{ marginBottom: '0.75rem' }}>
            Showing {result.value.items.length} of {result.value.total} (page{' '}
            {result.value.page}/{result.value.totalPages})
          </p>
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
        </>
      )}
    </AdminShell>
  );
}
