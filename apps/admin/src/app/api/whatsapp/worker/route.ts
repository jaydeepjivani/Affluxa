import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { runWhatsAppWorker } from '@/lib/whatsapp/whatsapp-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

/** Manual/cron worker tick — never part of CI4 request path. */
export async function POST(request: Request) {
  try {
    const profile = await requirePermission('whatsapp.manage');
    const body = (await request.json().catch(() => ({}))) as { limit?: number };
    const result = await runWhatsAppWorker(profile.id, body.limit ?? 10);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 500 },
      );
    }
    return NextResponse.json({ data: result.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}
