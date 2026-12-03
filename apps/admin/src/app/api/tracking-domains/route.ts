import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { createTrackingDomain, listTrackingDomains } from '@/lib/tracking-domains/domain-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

export async function GET() {
  try {
    await requirePermission('campaigns.manage');
    const result = await listTrackingDomains();
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status ?? 500 });
    return NextResponse.json({ data: result.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}

export async function POST(request: Request) {
  try {
    const profile = await requirePermission('campaigns.manage');
    const body = (await request.json()) as { hostname?: string; label?: string; is_default?: boolean };
    const result = await createTrackingDomain(
      { hostname: String(body.hostname ?? ''), label: body.label, is_default: Boolean(body.is_default) },
      profile.id,
    );
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
    return NextResponse.json({ data: result.value }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}
