import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createLandingPage,
  listLandingPages,
} from '@/lib/landing-pages/landing-page-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

export async function GET(request: Request) {
  try {
    await requirePermission('campaigns.manage');
    const url = new URL(request.url);
    const result = await listLandingPages({
      status: url.searchParams.get('status') ?? undefined,
      campaign_id: url.searchParams.get('campaign_id') ?? undefined,
      q: url.searchParams.get('q') ?? undefined,
      assignable_only: url.searchParams.get('assignable_only') === '1',
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 500 },
      );
    }
    return NextResponse.json({ data: result.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}

export async function POST(request: Request) {
  try {
    const profile = await requirePermission('campaigns.manage');
    const body = await request.json();
    const result = await createLandingPage(body, profile.id);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400 },
      );
    }
    return NextResponse.json({ data: result.value }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}
