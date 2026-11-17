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
import { POSTBACK_EVENTS, POSTBACK_MACROS } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import {
  listPostbackConfigs,
  listPostbackLogs,
} from '@/lib/postbacks/postback-service';
import { createPostbackAction, dispatchPostbackAction } from './actions';

type SearchParams = Promise<{
  error?: string;
  saved?: string;
  dispatched?: string;
  outcome?: string;
  q?: string;
}>;

export default async function PostbacksPage({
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
  const [configs, logs] = await Promise.all([
    listPostbackConfigs(),
    listPostbackLogs({ q: params.q }),
  ]);

  return (
    <AdminShell>
      <PageHeader
        title="Postbacks"
        description="Configure SSRF-safe postback URLs, macros, firing events and review dispatch logs."
      />

      {params.error ? (
        <ErrorState title="Postback error" detail={params.error} />
      ) : null}
      {params.saved ? <p role="status">Postback configuration saved.</p> : null}
      {params.dispatched ? (
        <p role="status">Dispatch recorded ({params.outcome}).</p>
      ) : null}

      <section style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1.1rem' }}>New postback</h2>
        <p style={{ color: 'var(--affluxa-color-muted, #555)' }}>
          Allowed macros: {POSTBACK_MACROS.join(' ')}
        </p>
        <form
          action={createPostbackAction}
          style={{
            display: 'grid',
            gap: '0.75rem',
            maxWidth: '40rem',
          }}
        >
          <TextField label="Name" name="name" required />
          <TextField label="Affiliate ID (UUID)" name="affiliate_id" required />
          <TextField label="Campaign ID (optional UUID)" name="campaign_id" />
          <TextField
            label="URL template (https)"
            name="url_template"
            required
            placeholder="https://tracker.example/pb?click={click_id}"
          />
          <label>
            Fire on (comma-separated)
            <input
              name="fire_on"
              defaultValue="lead.sold"
              style={{ display: 'block', marginTop: '0.25rem', width: '100%' }}
            />
          </label>
          <label>
            Method
            <select name="http_method" defaultValue="GET" style={{ display: 'block' }}>
              <option value="GET">GET</option>
              <option value="POST">POST</option>
            </select>
          </label>
          <label>
            Status
            <select name="status" defaultValue="active" style={{ display: 'block' }}>
              <option value="active">active</option>
              <option value="disabled">disabled</option>
            </select>
          </label>
          <TextField label="Secret header name (optional)" name="secret_header_name" />
          <TextField
            label="Secret value (shown only on write)"
            name="secret_value"
            type="password"
          />
          <Button type="submit">Save postback</Button>
        </form>
      </section>

      <section style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1.1rem' }}>Configured postbacks</h2>
        {!configs.ok ? (
          <ErrorState title="Unable to load configs" detail={configs.error} />
        ) : configs.value.length === 0 ? (
          <EmptyState title="No postbacks" detail="Create a configuration above." />
        ) : (
          <DataTable
            caption="Postback configs"
            headers={['Name', 'Affiliate', 'Events', 'Method', 'Secret', 'Status']}
          >
            {configs.value.map((row) => (
              <tr key={row.id}>
                <td style={{ padding: '0.5rem' }}>{row.name}</td>
                <td style={{ padding: '0.5rem' }}>
                  <code>{row.affiliate_id.slice(0, 8)}…</code>
                </td>
                <td style={{ padding: '0.5rem' }}>{row.fire_on.join(', ')}</td>
                <td style={{ padding: '0.5rem' }}>{row.http_method}</td>
                <td style={{ padding: '0.5rem' }}>
                  {row.has_secret ? 'yes' : 'no'}
                </td>
                <td style={{ padding: '0.5rem' }}>{row.status}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>

      {configs.ok && configs.value.length > 0 ? (
        <section style={{ marginBottom: '2rem' }}>
          <h2 style={{ fontSize: '1.1rem' }}>Manual dispatch (admin test)</h2>
          <form
            action={dispatchPostbackAction}
            style={{ display: 'grid', gap: '0.75rem', maxWidth: '40rem' }}
          >
            <label>
              Postback config
              <select name="postback_config_id" required style={{ display: 'block' }}>
                {configs.value.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Event type
              <select name="event_type" defaultValue="lead.sold" style={{ display: 'block' }}>
                {POSTBACK_EVENTS.map((event) => (
                  <option key={event} value={event}>
                    {event}
                  </option>
                ))}
              </select>
            </label>
            <TextField label="Event ID" name="event_id" required />
            <TextField label="External lead ID" name="external_lead_id" />
            <TextField label="Click ID" name="click_id" />
            <TextField label="Payout" name="payout" />
            <TextField label="Currency" name="currency" />
            <Button type="submit">Dispatch</Button>
          </form>
        </section>
      ) : null}

      <section>
        <h2 style={{ fontSize: '1.1rem' }}>Dispatch logs</h2>
        <form method="get" style={{ marginBottom: '0.75rem' }}>
          <TextField
            label="Search logs"
            name="q"
            defaultValue={params.q ?? ''}
            placeholder="event id, lead id, URL"
          />
          <Button type="submit" style={{ marginTop: '0.5rem' }}>
            Search
          </Button>
        </form>
        {!logs.ok ? (
          <ErrorState title="Unable to load logs" detail={logs.error} />
        ) : logs.value.length === 0 ? (
          <EmptyState title="No dispatch logs" detail="Successful and failed attempts appear here." />
        ) : (
          <DataTable
            caption="Postback logs"
            headers={[
              'Outcome',
              'Event',
              'Attempt',
              'Status',
              'Latency',
              'URL (redacted)',
              'Created',
            ]}
          >
            {logs.value.map((row) => (
              <tr key={row.id}>
                <td style={{ padding: '0.5rem' }}>{row.outcome}</td>
                <td style={{ padding: '0.5rem' }}>{row.event_id}</td>
                <td style={{ padding: '0.5rem' }}>{row.attempt}</td>
                <td style={{ padding: '0.5rem' }}>
                  {row.response_status ?? '—'}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  {row.latency_ms == null ? '—' : `${row.latency_ms}ms`}
                </td>
                <td style={{ padding: '0.5rem', wordBreak: 'break-all' }}>
                  {row.request_url_redacted}
                </td>
                <td style={{ padding: '0.5rem' }}>{row.created_at}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>
    </AdminShell>
  );
}
