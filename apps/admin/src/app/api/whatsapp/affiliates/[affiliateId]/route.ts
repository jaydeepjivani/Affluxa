import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { adminSetAffiliateNotification } from '@/lib/whatsapp/whatsapp-service';
import { getWhatsAppRuntimeStore } from '@/lib/whatsapp/runtime-store';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ affiliateId: string }> },
) {
  try {
    await requirePermission('whatsapp.manage');
    const { affiliateId } = await context.params;
    const prefs = getWhatsAppRuntimeStore().preferences.get(affiliateId);
    if (!prefs) {
      return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    }
    return NextResponse.json({ data: prefs });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ affiliateId: string }> },
) {
  try {
    const profile = await requirePermission('whatsapp.manage');
    const { affiliateId } = await context.params;
    const body = await request.json();
    const result = await adminSetAffiliateNotification(
      affiliateId,
      body,
      profile.id,
    );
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
