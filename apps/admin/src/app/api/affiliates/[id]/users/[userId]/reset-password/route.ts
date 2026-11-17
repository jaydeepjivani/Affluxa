import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { requestAffiliatePasswordReset } from '@/lib/affiliates/affiliate-service';

type RouteContext = { params: Promise<{ id: string; userId: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    const profile = await requirePermission('affiliates.manage');
    const { id, userId } = await context.params;
    const result = await requestAffiliatePasswordReset(id, userId, profile.id);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400 },
      );
    }
    return NextResponse.json({ data: result.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    const status = message === 'UNAUTHENTICATED' ? 401 : 403;
    return NextResponse.json({ error: message }, { status });
  }
}
