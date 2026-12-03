import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { getTrackingDomain, updateTrackingDomain } from '@/lib/tracking-domains/domain-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    await requirePermission('campaigns.manage');
    const { id } = await params;
    const result = await getTrackingDomain(id);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status ?? 404 });
    return NextResponse.json({ data: result.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const profile = await requirePermission('campaigns.manage');
    const { id } = await params;
    const body = (await request.json()) as { label?: string; is_default?: boolean; cname_target?: string };
    const result = await updateTrackingDomain(id, body, profile.id);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
    return NextResponse.json({ data: result.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}
