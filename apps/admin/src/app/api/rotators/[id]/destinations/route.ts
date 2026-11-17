import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import {
  setDestinationParams,
  upsertDestination,
} from '@/lib/rotators/rotator-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    const profile = await requirePermission('rotators.manage');
    const { id } = await params;
    const body = await request.json();
    const payload = {
      ...(body && typeof body === 'object' ? body : {}),
      rotator_id: id,
    };
    const result = await upsertDestination(payload, profile.id);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400 },
      );
    }

    if (body && typeof body === 'object' && Array.isArray((body as { mappings?: unknown }).mappings)) {
      const paramsResult = await setDestinationParams(
        result.value.id,
        (body as { mappings: unknown }).mappings,
        profile.id,
      );
      if (!paramsResult.ok) {
        return NextResponse.json(
          { error: paramsResult.error },
          { status: paramsResult.status ?? 400 },
        );
      }
    }

    return NextResponse.json({ data: result.value }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}
