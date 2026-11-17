import { NextResponse } from 'next/server';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import { affiliateErrorStatus } from '@/lib/affiliate-portal/http';
import {
  getAffiliateNotificationSettings,
  listAffiliateNotificationDeliveries,
  updateAffiliateNotificationSettings,
} from '@/lib/affiliate-portal/portal-service';

export async function GET(request: Request) {
  try {
    const profile = await requireAffiliatePermission(
      'affiliate.notifications.manage_self',
    );
    const url = new URL(request.url);
    if (url.searchParams.get('deliveries') === '1') {
      const deliveries = await listAffiliateNotificationDeliveries(
        profile.affiliate_id,
      );
      if (!deliveries.ok) {
        return NextResponse.json(
          { error: deliveries.error },
          { status: deliveries.status ?? 500 },
        );
      }
      return NextResponse.json({ data: deliveries.value });
    }
    const result = await getAffiliateNotificationSettings(profile.affiliate_id);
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

export async function PUT(request: Request) {
  try {
    const profile = await requireAffiliatePermission(
      'affiliate.notifications.manage_self',
    );
    const body = await request.json();
    const result = await updateAffiliateNotificationSettings(
      profile.affiliate_id,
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
