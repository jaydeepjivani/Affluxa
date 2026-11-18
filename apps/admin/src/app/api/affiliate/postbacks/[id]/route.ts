import { NextResponse } from 'next/server';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import { affiliateErrorStatus } from '@/lib/affiliate-portal/http';
import { updateAffiliatePostback } from '@/lib/affiliate-portal/portal-service';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const profile = await requireAffiliatePermission(
      'affiliate.postbacks.manage_self',
    );
    const { id } = await context.params;
    const body = await request.json();
    const result = await updateAffiliatePostback(
      profile.affiliate_id,
      profile.id,
      id,
      body,
    );
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400 },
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
