import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createIntegrationKey,
  listIntegrationKeys,
} from '@/lib/integration/admin-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    await requirePermission('integrations.manage');
    const { id } = await params;
    const result = await listIntegrationKeys(id);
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

export async function POST(request: Request, { params }: Params) {
  try {
    const profile = await requirePermission('integrations.manage');
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const result = await createIntegrationKey(
      id,
      String((body as { label?: string }).label ?? 'default'),
      profile.id,
    );
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400 },
      );
    }
    // Secret is included only in this create response.
    return NextResponse.json({ data: result.value }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}
