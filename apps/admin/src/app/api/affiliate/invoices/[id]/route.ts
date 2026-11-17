import { NextResponse } from 'next/server';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import { affiliateErrorStatus } from '@/lib/affiliate-portal/http';
import { getFinanceRuntimeStore } from '@/lib/finance/runtime-store';
import { toInvoiceSummary } from '@/lib/finance/finance-service';
import { getAffiliatePortalStore } from '@/lib/affiliate-portal/portal-runtime-store';

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const profile = await requireAffiliatePermission('affiliate.invoices.read');
    const { id } = await params;
    const finance = getFinanceRuntimeStore();
    const financeInvoice = finance.getInvoice(id);
    if (financeInvoice) {
      if (financeInvoice.affiliate_id !== profile.affiliate_id) {
        return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
      }
      return NextResponse.json({
        data: {
          invoice: toInvoiceSummary(financeInvoice),
          documents: finance.listDocuments(id, profile.affiliate_id),
          payment_history: finance
            .listPaymentHistory(id)
            .filter((h) => h.affiliate_id === profile.affiliate_id),
        },
      });
    }

    const portal = getAffiliatePortalStore();
    const invoice = portal.invoices.find((row) => row.id === id);
    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found.' }, { status: 404 });
    }
    if (invoice.affiliate_id !== profile.affiliate_id) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }
    return NextResponse.json({
      data: { invoice, documents: [], payment_history: [] },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json(
      { error: message },
      { status: affiliateErrorStatus(message) },
    );
  }
}
