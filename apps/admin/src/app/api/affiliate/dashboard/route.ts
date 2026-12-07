import { NextResponse } from 'next/server';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import { affiliateErrorStatus } from '@/lib/affiliate-portal/http';
import { getAffiliateDashboard } from '@/lib/affiliate-portal/portal-service';

export async function GET(request: Request) {
  try {
    const profile = await requireAffiliatePermission('affiliate.dashboard.read');
    const url = new URL(request.url);
    const result = await getAffiliateDashboard(
      profile.affiliate_id,
      url.searchParams.get('period'),
      url.searchParams.get('sub'),
    );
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
