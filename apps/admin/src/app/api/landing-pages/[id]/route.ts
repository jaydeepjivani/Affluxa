import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import {
  getLandingPage,
  updateLandingPage,
} from '@/lib/landing-pages/landing-page-service';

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
    const result = await getLandingPage(id);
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
    const result = await updateLandingPage(id, body, profile.id);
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
