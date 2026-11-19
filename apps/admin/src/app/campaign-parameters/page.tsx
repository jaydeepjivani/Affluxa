import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  buildTableHref,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  PaginationBar,
  TableToolbar,
  TextField,
} from '@affluxa/ui';
import { CANONICAL_TRACKING_PARAMS } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import {
  listMappings,
  listProfiles,
} from '@/lib/campaign-parameters/parameter-service';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';
import { createMappingAction } from './actions';

type SearchParams = Promise<{
  campaign_id?: string;
  profile_id?: string;
  q?: string;
  status?: string;
  page?: string;
  pageSize?: string;
  error?: string;
  saved?: string;
}>;

export default async function CampaignParametersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('campaigns.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const profiles = await listProfiles(params.campaign_id);
  const mappings = params.profile_id
    ? await listMappings(params.profile_id)
    : null;

  const filtered = profiles.ok
    ? profiles.value.filter((row) => {
        if (params.status && row.status !== params.status) return false;
        return matchesQuery(row as unknown as Record<string, unknown>, params.q, [
          'name',
          'status',
          'description',
          'campaign_id',
        ]);
      })
    : [];
  const page = profiles.ok
    ? paginateRows(filtered, { page: params.page, pageSize: params.pageSize })
    : null;
  const query = {
    q: params.q,
    status: params.status,
    campaign_id: params.campaign_id,
    profile_id: params.profile_id,
    pageSize: params.pageSize,
  };

  return (
    <AdminShell>
      <PageHeader
        title="Campaign parameters"
        description="Define tracking parameter and macro mapping profiles. Reserved/internal keys are blocked."
        actions={
          <>
            <Link href="/campaigns">Campaigns</Link>
            {' · '}
            <Link href="/campaign-parameters/new">
              <Button type="button">Add new profile</Button>
            </Link>
          </>
        }
      />
      {params.error ? (
        <ErrorState title="Action failed" detail={params.error} />
      ) : null}
      {params.saved ? <p role="status">Saved.</p> : null}

      <p style={{ color: 'var(--affluxa-color-muted)' }}>
        Canonical tracking keys: {CANONICAL_TRACKING_PARAMS.join(', ')}
      </p>

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="Name, description, campaign"
        pageSize={page?.pageSize ?? 25}
        filters={[
          {
            name: 'status',
            label: 'Status',
            type: 'select',
            defaultValue: params.status ?? '',
            options: [
              { value: '', label: 'All' },
              { value: 'draft', label: 'Draft' },
              { value: 'active', label: 'Active' },
              { value: 'archived', label: 'Archived' },
            ],
          },
          {
            name: 'campaign_id',
            label: 'Campaign ID',
            defaultValue: params.campaign_id ?? '',
            placeholder: 'UUID filter',
          },
        ]}
      >
        {params.profile_id ? (
          <input type="hidden" name="profile_id" value={params.profile_id} />
        ) : null}
      </TableToolbar>

      <section style={{ marginBottom: '2rem' }}>
        {!profiles.ok ? (
          <ErrorState title="Unable to load profiles" detail={profiles.error} />
        ) : !page || page.items.length === 0 ? (
          <EmptyState
            title="No profiles yet"
            action={
              <Link href="/campaign-parameters/new">
                <Button type="button">Add new profile</Button>
              </Link>
            }
          />
        ) : (
          <>
            <DataTable caption="Parameter profiles" headers={['Name', 'Status', 'Campaign', '']}>
              {page.items.map((profile) => (
                <tr key={profile.id}>
                  <td>{profile.name}</td>
                  <td>{profile.status}</td>
                  <td style={{ fontFamily: 'monospace' }}>
                    {profile.campaign_id.slice(0, 8)}…
                  </td>
                  <td>
                    <Link
                      href={buildTableHref('/campaign-parameters', query, {
                        profile_id: profile.id,
                        page: String(page.page),
                      })}
                    >
                      Mappings
                    </Link>
                  </td>
                </tr>
              ))}
            </DataTable>
            <PaginationBar
              page={page.page}
              totalPages={page.totalPages}
              total={page.total}
              pageSize={page.pageSize}
              hrefForPage={tableHrefFactory('/campaign-parameters', query)}
            />
          </>
        )}
      </section>

      {params.profile_id ? (
        <section>
          <h2>Mappings for profile</h2>
          <form
            action={createMappingAction}
            style={{
              display: 'grid',
              gap: '0.75rem',
              maxWidth: '32rem',
              marginBottom: '1rem',
            }}
          >
            <input type="hidden" name="profile_id" value={params.profile_id} />
            <TextField label="Source key" name="source_key" required placeholder="click_id" />
            <TextField
              label="Destination param"
              name="destination_param"
              required
              placeholder="cid"
            />
            <TextField
              label="Macro template"
              name="macro_template"
              placeholder="{click_id}"
            />
            <TextField
              label="Sort order"
              name="sort_order"
              type="number"
              min="0"
              defaultValue="0"
            />
            <label>
              <input type="checkbox" name="is_required" /> Required
            </label>
            <Button type="submit">Add mapping</Button>
          </form>
          {!mappings || !mappings.ok ? (
            <ErrorState
              title="Unable to load mappings"
              detail={mappings?.error ?? 'Unknown error'}
            />
          ) : mappings.value.length === 0 ? (
            <EmptyState title="No mappings yet" />
          ) : (
            <DataTable
              caption="Mappings"
              headers={['Source', 'Destination', 'Macro', 'Required']}
            >
              {mappings.value.map((mapping) => (
                <tr key={mapping.id}>
                  <td>{mapping.source_key}</td>
                  <td>{mapping.destination_param}</td>
                  <td>{mapping.macro_template ?? '—'}</td>
                  <td>{mapping.is_required ? 'Yes' : 'No'}</td>
                </tr>
              ))}
            </DataTable>
          )}
        </section>
      ) : null}
    </AdminShell>
  );
}
