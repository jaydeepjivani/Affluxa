import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { exportReportCsv } from '@/lib/analytics/analytics-service';

export async function GET(request: Request) {
  try {
    const profile = await requirePermission('reports.export');
    const url = new URL(request.url);
    const reportType = url.searchParams.get('report_type') ?? 'admin_dashboard';
    const result = await exportReportCsv({
      report_type: reportType,
      role: profile.role,
      affiliate_id: profile.affiliate_id,
      granted: profile.permissions,
      period: url.searchParams.get('period'),
      timezone: url.searchParams.get('timezone') ?? undefined,
      request_affiliate_id: url.searchParams.get('affiliate_id'),
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 500 },
      );
    }
    return new NextResponse(result.value.csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${result.value.filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    const status = message === 'UNAUTHENTICATED' ? 401 : 403;
    return NextResponse.json({ error: message }, { status });
  }
}
