import { NextResponse } from 'next/server';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import { affiliateErrorStatus } from '@/lib/affiliate-portal/http';
import {
  changeAffiliatePassword,
  getAffiliateProfile,
  updateAffiliateProfile,
} from '@/lib/affiliate-portal/portal-service';

export async function GET() {
  try {
    const profile = await requireAffiliatePermission(
      'affiliate.profile.update_self',
    );
    const result = await getAffiliateProfile(profile);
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
      'affiliate.profile.update_self',
    );
    const body = await request.json();
    if (body && typeof body === 'object' && 'new_password' in body) {
      const password = await changeAffiliatePassword(body);
      if (!password.ok) {
        return NextResponse.json(
          { error: password.error },
          { status: password.status ?? 400 },
        );
      }
      return NextResponse.json({ data: password.value });
    }
    const result = await updateAffiliateProfile(profile, body);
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
