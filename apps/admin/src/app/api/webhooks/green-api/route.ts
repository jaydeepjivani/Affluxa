import { NextResponse } from 'next/server';
import { handleGreenApiWebhook } from '@/lib/whatsapp/whatsapp-service';

/**
 * GREEN-API delivery status callbacks.
 * Authenticated via Authorization header (webhookUrlToken), not admin session.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const result = await handleGreenApiWebhook(request.headers, body);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status ?? 400 },
    );
  }
  return NextResponse.json({ data: result.value });
}
