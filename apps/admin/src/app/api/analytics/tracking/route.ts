import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { getTrackingAnalyticsReport } from '@/lib/analytics/analytics-service';

export async function GET(request: Request) {
  try {
    await requirePermission('reports.read');
    const url = new URL(request.url);
    const result = await getTrackingAnalyticsReport({
      rotator_id: url.searchParams.get('rotator_id') ?? undefined,
      business_date: url.searchParams.get('business_date') ?? undefined,
      timezone: url.searchParams.get('timezone') ?? undefined,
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
