import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { dispatchPostback } from '@/lib/postbacks/postback-service';
import type { PostbackEvent } from '@affluxa/shared';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

export async function POST(request: Request) {
  try {
    await requirePermission('leads.manage');
    const body = (await request.json()) as {
      postback_config_id?: string;
      event_type?: PostbackEvent;
      event_id?: string;
      external_lead_id?: string;
      context?: Record<string, unknown>;
      attempt?: number;
    };
    if (!body.postback_config_id || !body.event_type || !body.event_id) {
      return NextResponse.json(
        { error: 'postback_config_id, event_type and event_id are required.' },
        { status: 400 },
      );
    }
    const result = await dispatchPostback({
      postback_config_id: body.postback_config_id,
      event_type: body.event_type,
      event_id: body.event_id,
      external_lead_id: body.external_lead_id ?? null,
      context: (body.context ?? {}) as never,
      attempt: body.attempt,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400 },
      );
    }
    return NextResponse.json({ data: result.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}
