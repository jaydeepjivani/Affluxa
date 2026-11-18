import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import {
  getRotator,
  getRotatorAnalytics,
  setRotatorStatus,
  updateRotator,
} from '@/lib/rotators/rotator-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    await requirePermission('rotators.manage');
    const { id } = await params;
    const url = new URL(request.url);
    if (url.searchParams.get('analytics') === '1') {
      const analytics = await getRotatorAnalytics(
        id,
        url.searchParams.get('business_date') ?? undefined,
      );
      if (!analytics.ok) {
        return NextResponse.json(
          { error: analytics.error },
          { status: analytics.status ?? 500 },
        );
      }
      return NextResponse.json({ data: analytics.value });
    }
    const result = await getRotator(id);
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

export async function PATCH(request: Request, { params }: Params) {
  try {
    const profile = await requirePermission('rotators.manage');
    const { id } = await params;
    const body = await request.json();
    if (body && typeof body === 'object' && 'status_only' in body) {
      const result = await setRotatorStatus(
        id,
        String((body as { status: string }).status),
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
    const result = await updateRotator(id, body, profile.id);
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
