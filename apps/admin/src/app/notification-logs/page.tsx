import { redirect } from 'next/navigation';
import {
  AdminShell,
  DataTable,
  DateTimePicker,
  EmptyState,
  PageHeader,
  PaginationBar,
  TableToolbar,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { listNotificationLogs } from '@/lib/whatsapp/whatsapp-service';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';

type SearchParams = Promise<{
  q?: string;
  affiliate_id?: string;
  phone?: string;
  event_type?: string;
  status?: string;
  from?: string;
  to?: string;
  page?: string;
  pageSize?: string;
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
    limit: 200,
  });
  const filtered = logs.value.filter((row) =>
    matchesQuery(row as unknown as Record<string, unknown>, params.q, [
      'affiliate_id',
      'event_type',
      'outcome',
      'phone_redacted',
      'error_message',
    ]),
  );
  const page = paginateRows(filtered, {
    page: params.page,
    pageSize: params.pageSize,
  });
  const query = {
    q: params.q,
    affiliate_id: params.affiliate_id,
    phone: params.phone,
    event_type: params.event_type,
    status: params.status,
    from: params.from,
    to: params.to,
    pageSize: params.pageSize,
  };

  return (
    <AdminShell>
      <PageHeader
        title="Notification Logs"
        description="Searchable WhatsApp delivery logs with redacted request/response payloads and retry history."
      />

      <TableToolbar
        searchDefault={params.q ?? ''}
        searchPlaceholder="Affiliate, event, phone, error"
        pageSize={page.pageSize}
        filters={[
          {
            name: 'affiliate_id',
            label: 'Affiliate ID',
            defaultValue: params.affiliate_id ?? '',
          },
          {
            name: 'phone',
            label: 'Phone (last digits)',
            defaultValue: params.phone ?? '',
          },
          {
            name: 'event_type',
            label: 'Event',
            defaultValue: params.event_type ?? '',
          },
          {
            name: 'status',
            label: 'Status',
            type: 'select',
            defaultValue: params.status ?? '',
            options: [
              { value: '', label: 'All' },
              { value: 'accepted', label: 'Accepted' },
              { value: 'sent', label: 'Sent' },
              { value: 'delivered', label: 'Delivered' },
              { value: 'read', label: 'Read' },
              { value: 'failed', label: 'Failed' },
              { value: 'skipped', label: 'Skipped' },
              { value: 'dead_letter', label: 'Dead letter' },
            ],
          },
        ]}
      >
        <DateTimePicker
          label="From"
          name="from"
          defaultValue={params.from ?? ''}
        />
        <DateTimePicker label="To" name="to" defaultValue={params.to ?? ''} />
      </TableToolbar>

      {page.items.length === 0 ? (
        <EmptyState
          title="No notification logs"
          detail="Worker attempts and provider callbacks appear here with secrets/PII redacted."
        />
      ) : (
        <>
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
            {page.items.map((log) => (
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
          <PaginationBar
            page={page.page}
            totalPages={page.totalPages}
            total={page.total}
            pageSize={page.pageSize}
            hrefForPage={tableHrefFactory('/notification-logs', query)}
          />
        </>
      )}
    </AdminShell>
  );
}
