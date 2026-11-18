import { NextResponse } from 'next/server';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import { affiliateErrorStatus } from '@/lib/affiliate-portal/http';
import { listAffiliatePostbackLogs } from '@/lib/affiliate-portal/portal-service';

export async function GET() {
  try {
    const profile = await requireAffiliatePermission('affiliate.postbacks.read');
    const result = await listAffiliatePostbackLogs(profile.affiliate_id);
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
