import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { getLeadDetail } from '@/lib/leads/lead-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const profile = await requirePermission('leads.read');
    const { id } = await context.params;
    const result = await getLeadDetail(id, profile.id);
    if (!result.ok) {
      return NextResponse.json(
        result.gap
          ? {
              error: result.error,
              missing: result.gap.missing.map((item) => item.label),
            }
          : { error: result.error },
        { status: result.status ?? 500 },
      );
    }
    return NextResponse.json({ data: result.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}
