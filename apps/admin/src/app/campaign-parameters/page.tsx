import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  TextField,
} from '@affluxa/ui';
import { CANONICAL_TRACKING_PARAMS } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listCampaigns } from '@/lib/campaigns/campaign-service';
import {
  listMappings,
  listProfiles,
} from '@/lib/campaign-parameters/parameter-service';
import { createMappingAction, createProfileAction } from './actions';

type SearchParams = Promise<{
  campaign_id?: string;
  profile_id?: string;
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
  const [campaigns, profiles] = await Promise.all([
    listCampaigns({ pageSize: '100' }),
    listProfiles(params.campaign_id),
  ]);
  const mappings = params.profile_id
    ? await listMappings(params.profile_id)
    : null;

  return (
    <AdminShell>
      <PageHeader
        title="Campaign parameters"
        description="Define tracking parameter and macro mapping profiles. Reserved/internal keys are blocked."
        actions={<Link href="/campaigns">Campaigns</Link>}
      />
      {params.error ? (
        <ErrorState title="Action failed" detail={params.error} />
      ) : null}
      {params.saved ? <p role="status">Saved.</p> : null}

      <p style={{ color: 'var(--affluxa-color-muted)' }}>
        Canonical tracking keys: {CANONICAL_TRACKING_PARAMS.join(', ')}
      </p>

      <section style={{ marginBottom: '2rem' }}>
        <h2>Create profile</h2>
        {!campaigns.ok ? (
          <ErrorState title="Campaigns unavailable" detail={campaigns.error} />
        ) : campaigns.value.items.length === 0 ? (
          <EmptyState title="Create a campaign first" />
        ) : (
          <form
            action={createProfileAction}
            style={{ display: 'grid', gap: '0.75rem', maxWidth: '32rem' }}
          >
            <label style={{ display: 'grid', gap: '0.35rem' }}>
              <span>Campaign</span>
              <select
                name="campaign_id"
                required
                defaultValue={params.campaign_id ?? ''}
              >
                <option value="" disabled>
                  Select campaign
                </option>
                {campaigns.value.items.map((campaign) => (
                  <option key={campaign.id} value={campaign.id}>
                    {campaign.name}
                  </option>
                ))}
              </select>
            </label>
            <TextField label="Profile name" name="name" required />
            <label style={{ display: 'grid', gap: '0.35rem' }}>
              <span>Status</span>
              <select name="status" defaultValue="draft">
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <TextField label="Description" name="description" />
            <Button type="submit">Create profile</Button>
          </form>
        )}
      </section>

      <section style={{ marginBottom: '2rem' }}>
        <h2>Profiles</h2>
        {!profiles.ok ? (
          <ErrorState title="Unable to load profiles" detail={profiles.error} />
        ) : profiles.value.length === 0 ? (
          <EmptyState title="No profiles yet" />
        ) : (
          <DataTable
            caption="Parameter profiles"
            headers={['Name', 'Status', 'Campaign', '']}
          >
            {profiles.value.map((profile) => (
              <tr key={profile.id}>
                <td style={{ padding: '0.5rem' }}>{profile.name}</td>
                <td style={{ padding: '0.5rem' }}>{profile.status}</td>
                <td style={{ padding: '0.5rem', fontFamily: 'monospace' }}>
                  {profile.campaign_id.slice(0, 8)}…
                </td>
                <td style={{ padding: '0.5rem' }}>
                  <Link href={`/campaign-parameters?profile_id=${profile.id}`}>
                    Mappings
                  </Link>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>

      {params.profile_id ? (
        <section>
          <h2>Mappings for profile</h2>
          <form
            action={createMappingAction}
            style={{ display: 'grid', gap: '0.75rem', maxWidth: '32rem', marginBottom: '1rem' }}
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
            <TextField label="Sort order" name="sort_order" type="number" min="0" defaultValue="0" />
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
                  <td style={{ padding: '0.5rem' }}>{mapping.source_key}</td>
                  <td style={{ padding: '0.5rem' }}>{mapping.destination_param}</td>
                  <td style={{ padding: '0.5rem' }}>
                    {mapping.macro_template ?? '—'}
                  </td>
                  <td style={{ padding: '0.5rem' }}>
                    {mapping.is_required ? 'Yes' : 'No'}
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </section>
      ) : null}
    </AdminShell>
  );
}
