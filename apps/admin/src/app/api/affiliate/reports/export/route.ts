import { NextResponse } from 'next/server';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import { affiliateErrorStatus } from '@/lib/affiliate-portal/http';
import { exportReportCsv } from '@/lib/analytics/analytics-service';

/** Affiliate-only CSV export of own aggregate report (session-scoped). */
export async function GET(request: Request) {
  try {
    const profile = await requireAffiliatePermission('affiliate.dashboard.read');
    const url = new URL(request.url);
    const result = await exportReportCsv({
      report_type: 'affiliate_aggregates',
      role: 'affiliate',
      affiliate_id: profile.affiliate_id,
      period: url.searchParams.get('period'),
      timezone: url.searchParams.get('timezone') ?? undefined,
      // Ignore any client affiliate_id — session only.
      request_affiliate_id: profile.affiliate_id,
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
    return NextResponse.json(
      { error: message },
      { status: affiliateErrorStatus(message) },
    );
  }
}
