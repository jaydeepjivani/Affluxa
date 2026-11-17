import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { listAuditLogs } from '@/lib/audit/audit-service';

export async function GET(request: Request) {
  try {
    await requirePermission('audit.read');
    const url = new URL(request.url);
    const result = await listAuditLogs({
      q: url.searchParams.get('q') ?? undefined,
      resource_type: url.searchParams.get('resource_type') ?? undefined,
      page: url.searchParams.get('page') ?? undefined,
      pageSize: url.searchParams.get('pageSize') ?? undefined,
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
