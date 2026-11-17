import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { inviteAffiliateUser } from '@/lib/affiliates/affiliate-service';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const profile = await requirePermission('affiliates.manage');
    const { id } = await context.params;
    const body = await request.json();
    const result = await inviteAffiliateUser(id, body, profile.id);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400 },
      );
    }
    return NextResponse.json({ data: result.value }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    const status = message === 'UNAUTHENTICATED' ? 401 : 403;
    return NextResponse.json({ error: message }, { status });
  }
}
