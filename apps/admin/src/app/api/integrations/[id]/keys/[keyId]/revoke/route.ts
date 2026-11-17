import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { revokeIntegrationKey } from '@/lib/integration/admin-service';

type Params = { params: Promise<{ id: string; keyId: string }> };

export async function POST(_request: Request, { params }: Params) {
  try {
    const profile = await requirePermission('integrations.manage');
    const { id, keyId } = await params;
    const result = await revokeIntegrationKey(id, keyId, profile.id);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400 },
      );
    }
    return NextResponse.json({ data: result.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    const status = message === 'UNAUTHENTICATED' ? 401 : 403;
    return NextResponse.json({ error: message }, { status });
  }
}
