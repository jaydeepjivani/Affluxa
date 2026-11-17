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
import { listIntegrations, listRequestLogs } from '@/lib/integration/admin-service';

export default async function IntegrationsPage() {
  try {
    await requirePermission('integrations.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const integrations = await listIntegrations();
  const logs = await listRequestLogs({ limit: 20 });
  const rows = integrations.ok ? integrations.value : [];
  const logRows = logs.ok ? logs.value : [];

  return (
    <AdminShell>
      <PageHeader
        title="Integrations"
        description="CI4 lead ingestion credentials, mappings and request logs."
        actions={
          <Link href="/integrations/new">
            <Button type="button">New integration</Button>
          </Link>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          title="No integrations yet"
          detail="Create a CI4 integration, issue an HMAC key once, then configure field mappings."
        />
      ) : (
        <DataTable
          caption="Integrations"
          headers={['Name', 'Slug', 'Status', 'Rate / min', '']}
        >
          {rows.map((row) => (
            <tr key={row.id}>
              <td style={{ padding: '0.5rem' }}>{row.name}</td>
              <td style={{ padding: '0.5rem' }}>{row.slug}</td>
              <td style={{ padding: '0.5rem' }}>{row.status}</td>
              <td style={{ padding: '0.5rem' }}>{row.rate_limit_per_minute}</td>
              <td style={{ padding: '0.5rem' }}>
                <Link href={`/integrations/${row.id}`}>Manage</Link>
              </td>
            </tr>
          ))}
        </DataTable>
      )}

      <div style={{ marginTop: '2rem' }}>
        <h2 style={{ fontFamily: 'var(--affluxa-font-display)' }}>Recent request logs</h2>
        <p style={{ opacity: 0.8 }}>
          Secrets and unnecessary PII are redacted. Searchable by request ID and path.
        </p>
        {logRows.length === 0 ? (
          <EmptyState title="No requests logged" detail="Inbound CI4 calls appear here." />
        ) : (
          <DataTable
            caption="Recent integration requests"
            headers={['Received', 'Request ID', 'Path', 'Status', 'Outcome']}
          >
            {logRows.map((log) => (
              <tr key={log.id}>
                <td style={{ padding: '0.5rem' }}>{log.received_at}</td>
                <td style={{ padding: '0.5rem' }}>{log.request_id}</td>
                <td style={{ padding: '0.5rem' }}>{log.path}</td>
                <td style={{ padding: '0.5rem' }}>{log.status_code}</td>
                <td style={{ padding: '0.5rem' }}>{log.outcome}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </div>
    </AdminShell>
  );
}
