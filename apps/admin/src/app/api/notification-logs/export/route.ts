import { NextResponse } from 'next/server';
import { buildCsv } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listNotificationLogs } from '@/lib/whatsapp/whatsapp-service';
import { loadAssignmentRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { matchesQuery } from '@/lib/table-query';
import { LOG_EXPORT_COLUMNS, LOG_SEARCH_KEYS, toLogExportRows } from '@/lib/whatsapp/notification-log-view';

/** Same cap as /notification-logs, so the file holds exactly what the page can show. */
const EXPORT_LIMIT = 200;

function errorStatus(message: string): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE' || message === 'PROFILE_REQUIRED') return 403;
  return 500;
}

/**
 * CSV of the notification logs matching the page's filters (affiliate_id, phone, event_type,
 * status, from, to, q). Only ids, event, attempt, outcome and error — no phones or payloads.
 */
export async function GET(request: Request) {
  try {
    await requirePermission('notifications.read');
    const url = new URL(request.url);
    const param = (name: string) => url.searchParams.get(name) ?? undefined;
    const [logs, refs] = await Promise.all([
      listNotificationLogs({
        affiliate_id: param('affiliate_id'),
        phone: param('phone'),
        event_type: param('event_type'),
        status: param('status'),
        from: param('from'),
        to: param('to'),
        limit: EXPORT_LIMIT,
      }),
      loadAssignmentRefs().catch(() => null),
    ]);
    const q = param('q');
    const names = new Map((refs?.affiliates ?? []).map((a) => [a.id, a.name]));
    const rows = toLogExportRows(
      logs.value.filter((log) => matchesQuery(log as unknown as Record<string, unknown>, q, LOG_SEARCH_KEYS)),
      (id) => names.get(id),
    );
    const csv = buildCsv({ columns: LOG_EXPORT_COLUMNS, rows });
    if (!csv.ok) return NextResponse.json({ error: csv.error }, { status: 500 });
    return new NextResponse(csv.csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="notification-logs.csv"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    const status = errorStatus(message);
    return NextResponse.json({ error: status === 500 ? 'Export failed' : message }, { status });
  }
}
