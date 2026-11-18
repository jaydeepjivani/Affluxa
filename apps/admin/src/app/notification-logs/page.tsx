import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  DataTable,
  EmptyState,
  PageHeader,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { listNotificationLogs } from '@/lib/whatsapp/whatsapp-service';

type SearchParams = Promise<{
  affiliate_id?: string;
  phone?: string;
  event_type?: string;
  status?: string;
  from?: string;
  to?: string;
}>;

export default async function NotificationLogsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('notifications.read');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const logs = await listNotificationLogs({
    affiliate_id: params.affiliate_id,
    phone: params.phone,
    event_type: params.event_type,
    status: params.status,
    from: params.from,
    to: params.to,
    limit: 100,
  });

  return (
    <AdminShell>
      <PageHeader
        title="Notification Logs"
        description="Searchable WhatsApp delivery logs with redacted request/response payloads and retry history."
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
          Affiliate ID
          <input
            name="affiliate_id"
            defaultValue={params.affiliate_id ?? ''}
            style={{ display: 'block', marginTop: '0.25rem' }}
          />
        </label>
        <label>
          Phone (last digits)
          <input
            name="phone"
            defaultValue={params.phone ?? ''}
            style={{ display: 'block', marginTop: '0.25rem' }}
          />
        </label>
        <label>
          Event
          <input
            name="event_type"
            defaultValue={params.event_type ?? ''}
            style={{ display: 'block', marginTop: '0.25rem' }}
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
            <option value="accepted">Accepted</option>
            <option value="sent">Sent</option>
            <option value="delivered">Delivered</option>
            <option value="read">Read</option>
            <option value="failed">Failed</option>
            <option value="skipped">Skipped</option>
            <option value="dead_letter">Dead letter</option>
          </select>
        </label>
        <label>
          From
          <input
            name="from"
            type="datetime-local"
            defaultValue={params.from ?? ''}
            style={{ display: 'block', marginTop: '0.25rem' }}
          />
        </label>
        <label>
          To
          <input
            name="to"
            type="datetime-local"
            defaultValue={params.to ?? ''}
            style={{ display: 'block', marginTop: '0.25rem' }}
          />
        </label>
        <div style={{ alignSelf: 'end' }}>
          <Button type="submit">Search</Button>
        </div>
      </form>

      {logs.value.length === 0 ? (
        <EmptyState
          title="No notification logs"
          detail="Worker attempts and provider callbacks appear here with secrets/PII redacted."
        />
      ) : (
        <DataTable
          caption="WhatsApp notification logs"
          headers={[
            'When',
            'Affiliate',
            'Event',
            'Attempt',
            'Outcome',
            'Phone',
            'Error',
          ]}
        >
          {logs.value.map((log) => (
            <tr key={log.id}>
              <td style={{ padding: '0.5rem' }}>{log.created_at}</td>
              <td style={{ padding: '0.5rem' }}>{log.affiliate_id ?? '—'}</td>
              <td style={{ padding: '0.5rem' }}>{log.event_type}</td>
              <td style={{ padding: '0.5rem' }}>{log.attempt}</td>
              <td style={{ padding: '0.5rem' }}>{log.outcome}</td>
              <td style={{ padding: '0.5rem' }}>{log.phone_redacted ?? '—'}</td>
              <td style={{ padding: '0.5rem' }}>{log.error_message ?? '—'}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </AdminShell>
  );
}
