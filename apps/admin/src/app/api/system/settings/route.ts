import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import {
  getSystemSettings,
  updateSystemSettings,
} from '@/lib/system/settings-service';

export async function GET() {
  try {
    await requirePermission('admin.access');
    const settings = await getSystemSettings();
    return NextResponse.json({ data: settings });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    const status = message === 'UNAUTHENTICATED' ? 401 : 403;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function PUT(request: Request) {
  try {
    const profile = await requirePermission('system.settings.manage');
    const body = await request.json();
    const result = await updateSystemSettings(body, profile.id);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({ data: result.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    const status = message === 'UNAUTHENTICATED' ? 401 : 403;
    return NextResponse.json({ error: message }, { status });
  }
}
