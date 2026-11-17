import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createMapping,
  listMappings,
} from '@/lib/campaign-parameters/parameter-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

export async function GET(request: Request) {
  try {
    await requirePermission('campaigns.manage');
    const url = new URL(request.url);
    const profileId = url.searchParams.get('profile_id');
    if (!profileId) {
      return NextResponse.json({ error: 'profile_id is required.' }, { status: 400 });
    }
    const result = await listMappings(profileId);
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
    const result = await createMapping(body, profile.id);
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
