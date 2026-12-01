import { NextResponse } from 'next/server';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import { requireAdminSession, type SessionProfile } from '@/lib/auth/session';
import {
  actorMayDelete,
  deleteRecord,
  getDeletableResource,
} from '@/lib/records/record-delete';

type RouteContext = { params: Promise<{ resource: string; id: string }> };

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE' || message === 'PROFILE_REQUIRED') {
    return 403;
  }
  return fallback;
}

async function actorFor(resourceKey: string): Promise<SessionProfile> {
  const spec = getDeletableResource(resourceKey);
  try {
    return await requireAdminSession();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    if (!spec?.selfPermission) throw error;
    if (message !== 'FORBIDDEN' && message !== 'UNAUTHENTICATED') throw error;
    return requireAffiliatePermission(spec.selfPermission);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { resource, id } = await context.params;
  const spec = getDeletableResource(resource);
  if (!spec) {
    return NextResponse.json(
      { error: 'That record type cannot be deleted.' },
      { status: 404 },
    );
  }
  try {
    const actor = await actorFor(resource);
    if (!actorMayDelete(actor, spec)) {
      return NextResponse.json(
        { error: 'You do not have permission to delete this.' },
        { status: 403 },
      );
    }
    const result = await deleteRecord(resource, id, actor, { name: spec.label });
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
