import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { listNotificationLogs } from '@/lib/whatsapp/whatsapp-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

export async function GET(request: Request) {
  try {
    await requirePermission('notifications.read');
    const url = new URL(request.url);
    const result = await listNotificationLogs({
      affiliate_id: url.searchParams.get('affiliate_id') ?? undefined,
      phone: url.searchParams.get('phone') ?? undefined,
      event_type: url.searchParams.get('event_type') ?? undefined,
      template_id: url.searchParams.get('template_id') ?? undefined,
      status: url.searchParams.get('status') ?? undefined,
      from: url.searchParams.get('from') ?? undefined,
      to: url.searchParams.get('to') ?? undefined,
      limit: url.searchParams.get('limit')
        ? Number(url.searchParams.get('limit'))
        : 50,
    });
    return NextResponse.json({ data: result.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}
