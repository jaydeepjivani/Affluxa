import { NextResponse } from 'next/server';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import { affiliateErrorStatus } from '@/lib/affiliate-portal/http';
import {
  generateAffiliateTrackingLink,
  listAffiliateOwnLinks,
  listAffiliateTrackingLinks,
} from '@/lib/affiliate-portal/portal-service';

export async function GET(request: Request) {
  try {
    const profile = await requireAffiliatePermission('affiliate.links.read');
    const url = new URL(request.url);
    if (url.searchParams.get('history') === '1') {
      const history = await listAffiliateTrackingLinks(profile.affiliate_id);
      if (!history.ok) {
        return NextResponse.json(
          { error: history.error },
          { status: history.status ?? 500 },
        );
      }
      return NextResponse.json({ data: history.value });
    }
    const result = await listAffiliateOwnLinks(profile.affiliate_id);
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

export async function POST(request: Request) {
  try {
    const profile = await requireAffiliatePermission('affiliate.links.generate');
    const body = await request.json();
    const result = await generateAffiliateTrackingLink(
      profile.affiliate_id,
      profile.id,
      body,
    );
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400 },
      );
    }
    return NextResponse.json({ data: result.value }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json(
      { error: message },
      { status: affiliateErrorStatus(message) },
    );
  }
}
