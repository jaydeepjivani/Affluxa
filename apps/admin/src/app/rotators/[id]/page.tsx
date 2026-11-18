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
import { requirePermission } from '@/lib/auth/authorize';
import {
  getRotator,
  getRotatorAnalytics,
} from '@/lib/rotators/rotator-service';
import { UrlMacroHints } from '@/components/url-macro-hints';
import {
  createDestinationAction,
  setRotatorStatusAction,
  updateRotatorAction,
} from '../actions';

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ error?: string; saved?: string }>;

export default async function RotatorDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('rotators.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const { id } = await params;
  const query = await searchParams;
  const result = await getRotator(id);
  if (!result.ok) {
    return (
      <AdminShell>
        <ErrorState title="Rotator unavailable" detail={result.error} />
      </AdminShell>
    );
  }

  const rotator = result.value;
  const analytics = await getRotatorAnalytics(id);

  return (
    <AdminShell>
      <PageHeader
        title={rotator.name}
        description={`Public link /r/${rotator.slug} · ${rotator.timezone}`}
        actions={<Link href="/rotators">Back to list</Link>}
      />
      {query.error ? (
        <ErrorState title="Update failed" detail={query.error} />
      ) : null}
      {query.saved ? <p>Saved.</p> : null}

      <section style={{ marginBottom: '1.5rem' }}>
        <h2>Controls</h2>
        <form
          action={setRotatorStatusAction}
          style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}
        >
          <input type="hidden" name="id" value={rotator.id} />
          <Button type="submit" name="status" value="active">
            Resume / activate
          </Button>
          <Button type="submit" name="status" value="paused">
            Pause
          </Button>
          <Button type="submit" name="status" value="archived">
            Archive
          </Button>
        </form>
      </section>

      <section style={{ marginBottom: '1.5rem' }}>
        <h2>Configuration</h2>
        <form
          action={updateRotatorAction}
          style={{ display: 'grid', gap: '0.75rem', maxWidth: '36rem' }}
        >
          <input type="hidden" name="id" value={rotator.id} />
          <label>
            Name
            <input
              name="name"
              defaultValue={rotator.name}
              required
              style={{ display: 'block', width: '100%' }}
            />
          </label>
          <label>
            Slug
            <input
              name="slug"
              defaultValue={rotator.slug}
              required
              style={{ display: 'block', width: '100%' }}
            />
          </label>
          <label>
            Status
            <select
              name="status"
              defaultValue={rotator.status}
              style={{ display: 'block' }}
            >
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label>
            Timezone
            <input
              name="timezone"
              defaultValue={rotator.timezone}
              style={{ display: 'block', width: '100%' }}
            />
          </label>
          <label>
            Campaign IDs
            <input
              name="campaign_ids"
              defaultValue={rotator.campaign_ids.join(',')}
              style={{ display: 'block', width: '100%' }}
            />
          </label>
          <label>
            Notes
            <textarea
              name="notes"
              defaultValue={rotator.notes}
              rows={3}
              style={{ display: 'block', width: '100%' }}
            />
          </label>
          <Button type="submit">Save rotator</Button>
        </form>
      </section>

      <section style={{ marginBottom: '1.5rem' }}>
        <h2>Destinations</h2>
        {rotator.destinations.length === 0 ? (
          <EmptyState
            title="No destinations"
            detail="Add weighted regular destinations and optional fallback."
          />
        ) : (
          <DataTable
            caption="Rotator destinations"
            headers={[
              'Label',
              'Weight',
              'Daily cap',
              'Status',
              'Fallback',
              'URL',
            ]}
          >
            {rotator.destinations.map((dest) => (
              <tr key={dest.id}>
                <td style={{ padding: '0.5rem' }}>{dest.label}</td>
                <td style={{ padding: '0.5rem' }}>{dest.weight}</td>
                <td style={{ padding: '0.5rem' }}>
                  {dest.daily_cap == null ? '∞' : dest.daily_cap}
                </td>
                <td style={{ padding: '0.5rem' }}>{dest.status}</td>
                <td style={{ padding: '0.5rem' }}>
                  {dest.is_fallback ? 'Yes' : 'No'}
                </td>
                <td
                  style={{
                    padding: '0.5rem',
                    maxWidth: '16rem',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {dest.destination_url}
                </td>
              </tr>
            ))}
          </DataTable>
        )}

        <h3 style={{ marginTop: '1rem' }}>Add destination</h3>
        <form
          action={createDestinationAction}
          style={{ display: 'grid', gap: '0.75rem', maxWidth: '36rem' }}
        >
          <input type="hidden" name="rotator_id" value={rotator.id} />
          <label>
            Label
            <input name="label" required style={{ display: 'block', width: '100%' }} />
          </label>
          <label>
            Landing page ID
            <input
              name="landing_page_id"
              required
              style={{ display: 'block', width: '100%' }}
            />
          </label>
          <label>
            Destination URL (https)
            <input
              name="destination_url"
              required
              placeholder="https://offers.example.com/land?aff={affiliate_id}&clk={click_id}"
              style={{ display: 'block', width: '100%' }}
            />
          </label>
          <UrlMacroHints kind="rotator" targetInputName="destination_url" />
          <label>
            Weight
            <input
              name="weight"
              type="number"
              min={1}
              defaultValue={1}
              style={{ display: 'block', width: '100%' }}
            />
          </label>
          <label>
            Daily accepted-lead cap (optional)
            <input
              name="daily_cap"
              type="number"
              min={0}
              style={{ display: 'block', width: '100%' }}
            />
          </label>
          <label>
            Status
            <select name="status" defaultValue="active" style={{ display: 'block' }}>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
            </select>
          </label>
          <label>
            <input type="checkbox" name="is_fallback" value="1" /> Fallback destination
          </label>
          <Button type="submit">Add destination</Button>
        </form>
      </section>

      <section>
        <h2>Analytics (today in rotator timezone)</h2>
        {!analytics.ok ? (
          <ErrorState title="Analytics unavailable" detail={analytics.error} />
        ) : (
          <>
            <p>
              Business date {analytics.value.business_date}:{' '}
              {analytics.value.total_clicks} clicks ·{' '}
              {analytics.value.total_accepted} accepted ·{' '}
              {analytics.value.total_sold} sold ·{' '}
              {analytics.value.fallback_clicks} fallback clicks · conversion{' '}
              {analytics.value.conversion_rate == null
                ? 'n/a'
                : `${(analytics.value.conversion_rate * 100).toFixed(1)}%`}
            </p>
            <DataTable
              caption="Destination analytics"
              headers={[
                'Destination',
                'Clicks',
                'Accepted',
                'Sold',
                'Share',
                'Caps left',
              ]}
            >
              {analytics.value.destinations.map((row) => (
                <tr key={row.destination_id}>
                  <td style={{ padding: '0.5rem' }}>
                    {row.label}
                    {row.is_fallback ? ' (fallback)' : ''}
                  </td>
                  <td style={{ padding: '0.5rem' }}>{row.clicks}</td>
                  <td style={{ padding: '0.5rem' }}>{row.accepted}</td>
                  <td style={{ padding: '0.5rem' }}>{row.sold}</td>
                  <td style={{ padding: '0.5rem' }}>
                    {row.actual_share == null
                      ? '—'
                      : `${(row.actual_share * 100).toFixed(1)}%`}
                  </td>
                  <td style={{ padding: '0.5rem' }}>
                    {row.caps_remaining == null ? '∞' : row.caps_remaining}
                  </td>
                </tr>
              ))}
            </DataTable>
          </>
        )}
      </section>
    </AdminShell>
  );
}
