import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import {
  getWhatsAppSettings,
  testWhatsAppConnection,
  updateWhatsAppSettings,
} from '@/lib/whatsapp/whatsapp-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

export async function GET() {
  try {
    await requirePermission('whatsapp.manage');
    const result = await getWhatsAppSettings();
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

export async function PUT(request: Request) {
  try {
    const profile = await requirePermission('whatsapp.manage');
    const body = await request.json();
    const result = await updateWhatsAppSettings(body, profile.id);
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

export async function POST(request: Request) {
  try {
    const profile = await requirePermission('whatsapp.manage');
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
    };
    if (body.action !== 'test') {
      return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
    }
    const result = await testWhatsAppConnection(profile.id);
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
