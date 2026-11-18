import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { listRequestLogs } from '@/lib/integration/admin-service';

export async function GET(request: Request) {
  try {
    await requirePermission('integrations.manage');
    const url = new URL(request.url);
    const result = await listRequestLogs({
      integrationId: url.searchParams.get('integration_id') ?? undefined,
      q: url.searchParams.get('q') ?? undefined,
      limit: Number(url.searchParams.get('limit') ?? 50),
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
    const status = message === 'UNAUTHENTICATED' ? 401 : 403;
    return NextResponse.json({ error: message }, { status });
  }
}
