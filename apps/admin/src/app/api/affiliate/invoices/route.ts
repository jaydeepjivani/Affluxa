import { NextResponse } from 'next/server';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import { affiliateErrorStatus } from '@/lib/affiliate-portal/http';
import {
  listAffiliateInvoices,
  uploadAffiliateInvoiceDocument,
} from '@/lib/affiliate-portal/portal-service';

export async function GET() {
  try {
    const profile = await requireAffiliatePermission('affiliate.invoices.read');
    const result = await listAffiliateInvoices(profile.affiliate_id);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 500 },
      );
    }
    return NextResponse.json({ data: result.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json(
      { error: message },
      { status: affiliateErrorStatus(message) },
    );
  }
}

export async function POST(request: Request) {
  try {
    const profile = await requireAffiliatePermission('affiliate.invoices.upload');
    const body = await request.json();
    const result = await uploadAffiliateInvoiceDocument(
      profile.affiliate_id,
      profile.id,
      body,
    );
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400 },
      );
    }
    return NextResponse.json({ data: result.value }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json(
      { error: message },
      { status: affiliateErrorStatus(message) },
    );
  }
}
