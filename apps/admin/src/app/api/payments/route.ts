import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { listPayments, updateInvoicePayment } from '@/lib/finance/finance-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

export async function GET(request: Request) {
  try {
    await requirePermission('invoices.manage');
    const url = new URL(request.url);
    const result = await listPayments({
      affiliate_id: url.searchParams.get('affiliate_id') ?? undefined,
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

export async function PATCH(request: Request) {
  try {
    const profile = await requirePermission('invoices.manage');
    const body = await request.json();
    const invoiceId = String((body as { invoice_id?: string }).invoice_id ?? '').trim();
    if (!invoiceId) {
      return NextResponse.json({ error: 'invoice_id is required.' }, { status: 400 });
    }
    const result = await updateInvoicePayment(invoiceId, profile.id, body);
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
