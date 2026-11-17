import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { listPostbackLogs } from '@/lib/postbacks/postback-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

export async function GET(request: Request) {
  try {
    await requirePermission('leads.manage');
    const url = new URL(request.url);
    const result = await listPostbackLogs({
      affiliate_id: url.searchParams.get('affiliate_id') ?? undefined,
      q: url.searchParams.get('q') ?? undefined,
      outcome: url.searchParams.get('outcome') ?? undefined,
    });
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
