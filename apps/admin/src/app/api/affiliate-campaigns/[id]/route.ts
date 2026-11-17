import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import {
  getAssignment,
  setAssignmentStatus,
  upsertAssignment,
} from '@/lib/affiliate-campaigns/assignment-service';

type RouteContext = { params: Promise<{ id: string }> };

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requirePermission('campaigns.manage');
    const { id } = await context.params;
    const result = await getAssignment(id);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 404 },
      );
    }
    return NextResponse.json({ data: result.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const profile = await requirePermission('campaigns.manage');
    const { id } = await context.params;
    const body = await request.json();
    if (body && typeof body === 'object' && 'status_only' in body) {
      const result = await setAssignmentStatus(
        id,
        String((body as { status?: string }).status ?? ''),
        profile.id,
      );
      if (!result.ok) {
        return NextResponse.json(
          { error: result.error },
          { status: result.status ?? 400 },
        );
      }
      return NextResponse.json({ data: result.value });
    }

    const existing = await getAssignment(id);
    if (!existing.ok) {
      return NextResponse.json(
        { error: existing.error },
        { status: existing.status ?? 404 },
      );
    }
    const result = await upsertAssignment(
      {
        ...existing.value,
        ...body,
        affiliate_id: existing.value.affiliate_id,
        campaign_id: existing.value.campaign_id,
      },
      profile.id,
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
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}
