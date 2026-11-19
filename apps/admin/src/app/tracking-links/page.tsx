import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  PaginationBar,
  TableToolbar,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { listTrackingLinks } from '@/lib/tracking/tracking-link-service';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';

type SearchParams = Promise<{
  error?: string;
  saved?: string;
  click_id?: string;
  q?: string;
  page?: string;
  pageSize?: string;
}>;

export default async function TrackingLinksPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('leads.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const result = await listTrackingLinks();
  const filtered = result.ok
    ? result.value.filter((row) =>
        matchesQuery(row as unknown as Record<string, unknown>, params.q, [
          'click_id',
          'affiliate_id',
          'campaign_id',
          'generated_url',
          'base_url',
        ]),
      )
    : [];
  const page = result.ok
    ? paginateRows(filtered, { page: params.page, pageSize: params.pageSize })
    : null;
  const query = { q: params.q, pageSize: params.pageSize };

  return (
    <AdminShell>
      <PageHeader
        title="Tracking Links"
        description="Generate campaign/affiliate links with locked attribution and click IDs."
        actions={
          <Link href="/tracking-links/new">
            <Button type="button">Create tracking link</Button>
          </Link>
        }
      />

      {params.error ? (
        <ErrorState title="Could not generate link" detail={params.error} />
      ) : null}
      {params.saved ? (
        <p role="status">
          Link generated{params.click_id ? ` (${params.click_id})` : ''}.
        </p>
      ) : null}

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="Click ID, affiliate, campaign, URL"
        pageSize={page?.pageSize ?? 25}
      />

      {!result.ok ? (
        <ErrorState title="Unable to load links" detail={result.error} />
      ) : !page || page.items.length === 0 ? (
        <EmptyState
          title="No generated links yet"
          detail="Create a tracking link for an affiliate/campaign pair."
          action={
            <Link href="/tracking-links/new">
              <Button type="button">Create tracking link</Button>
            </Link>
          }
        />
      ) : (
        <>
          <DataTable
            caption="Generated tracking links"
            headers={['Click ID', 'Affiliate', 'Campaign', 'URL', 'Created']}
          >
            {page.items.map((row) => (
              <tr key={row.id}>
                <td>{row.click_id}</td>
                <td>
                  <code>{row.affiliate_id.slice(0, 8)}…</code>
                </td>
                <td>
                  <code>{row.campaign_id.slice(0, 8)}…</code>
                </td>
                <td style={{ wordBreak: 'break-all' }}>
                  <a href={row.generated_url}>{row.generated_url}</a>
                </td>
                <td>{row.created_at}</td>
              </tr>
            ))}
          </DataTable>
          <PaginationBar
            page={page.page}
            totalPages={page.totalPages}
            total={page.total}
            pageSize={page.pageSize}
            hrefForPage={tableHrefFactory('/tracking-links', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
