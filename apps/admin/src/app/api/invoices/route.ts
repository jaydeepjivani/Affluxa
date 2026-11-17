import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import {
  generateInvoices,
  listAdminInvoices,
  previewInvoiceGeneration,
} from '@/lib/finance/finance-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

export async function GET(request: Request) {
  try {
    await requirePermission('invoices.manage');
    const url = new URL(request.url);
    const result = await listAdminInvoices({
      affiliate_id: url.searchParams.get('affiliate_id') ?? undefined,
      invoice_status: url.searchParams.get('invoice_status') ?? undefined,
      period_start: url.searchParams.get('period_start') ?? undefined,
      period_end: url.searchParams.get('period_end') ?? undefined,
    });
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
    const profile = await requirePermission('invoices.manage');
    const body = await request.json();
    const mode = String((body as { mode?: string }).mode ?? 'generate');
    if (mode === 'preview') {
      const result = await previewInvoiceGeneration(body);
      if (!result.ok) {
        return NextResponse.json(
          { error: result.error },
          { status: result.status ?? 400 },
        );
      }
      return NextResponse.json({ data: result.value });
    }
    const result = await generateInvoices(body, profile.id);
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
