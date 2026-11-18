import { NextResponse } from 'next/server';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import { affiliateErrorStatus } from '@/lib/affiliate-portal/http';
import { getAffiliateReport } from '@/lib/analytics/analytics-service';

export async function GET(request: Request) {
  try {
    const profile = await requireAffiliatePermission('affiliate.dashboard.read');
    const url = new URL(request.url);
    // Ignore client-supplied affiliate_id — always session-scoped.
    const result = await getAffiliateReport({
      affiliate_id: profile.affiliate_id,
      period: url.searchParams.get('period'),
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
    return NextResponse.json(
      { error: message },
      { status: affiliateErrorStatus(message) },
    );
  }
}
