import type { AffiliateInvoiceSummary } from '@affluxa/shared';
import type { AffiliateApiClient } from '../api/client';

export type InvoiceDetailModel = {
  invoice: AffiliateInvoiceSummary;
  documents: Array<{
    id: string;
    filename: string;
    content_type: string;
    byte_size: number;
    storage_path: string;
  }>;
  payment_history: Array<{
    id: string;
    from_status: string | null;
    to_status: string;
    payment_date: string | null;
    payment_reference: string | null;
    note: string | null;
    created_at: string;
  }>;
};

export type InvoicesScreenModel = {
  title: 'Invoices';
  description: string;
  invoices: AffiliateInvoiceSummary[];
  selected: InvoiceDetailModel | null;
  error: string | null;
};

export const invoicesCopy = {
  title: 'Invoices',
  description:
    'Your settlement periods, approved amounts, upload status, payment status/date/notes. Documents are private to you and admins.',
} as const;

function asInvoiceRows(data: unknown): AffiliateInvoiceSummary[] {
  if (!Array.isArray(data)) return [];
  return data.filter(
    (row): row is AffiliateInvoiceSummary =>
      Boolean(row) &&
      typeof row === 'object' &&
      typeof (row as AffiliateInvoiceSummary).id === 'string' &&
      typeof (row as AffiliateInvoiceSummary).affiliate_id === 'string',
  );
}

export async function uploadInvoiceDocument(
  api: AffiliateApiClient,
  input: {
    invoice_id: string;
    filename: string;
    content_type: string;
    byte_size: number;
  },
): Promise<{ ok: true; storage_path: string } | { ok: false; error: string }> {
  const result = await api.uploadInvoice(input);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  const data = result.data as { storage_path?: string } | null;
  return {
    ok: true,
    storage_path: data?.storage_path ?? '',
  };
}

export async function loadInvoicesScreen(
  api: AffiliateApiClient,
  selectedInvoiceId?: string,
): Promise<InvoicesScreenModel> {
  const result = await api.getInvoices();
  if (!result.ok) {
    return {
      title: 'Invoices',
      description: invoicesCopy.description,
      invoices: [],
      selected: null,
      error: result.error,
    };
  }

  const invoices = asInvoiceRows(result.data);
  let selected: InvoiceDetailModel | null = null;
  let error: string | null = null;

  if (selectedInvoiceId) {
    const detail = await api.getInvoice(selectedInvoiceId);
    if (!detail.ok) {
      error = detail.error;
    } else if (detail.data && typeof detail.data === 'object') {
      const payload = detail.data as InvoiceDetailModel;
      selected = {
        invoice: payload.invoice,
        documents: Array.isArray(payload.documents) ? payload.documents : [],
        payment_history: Array.isArray(payload.payment_history)
          ? payload.payment_history
          : [],
      };
    }
  }

  return {
    title: 'Invoices',
    description: invoicesCopy.description,
    invoices,
    selected,
    error,
  };
}

/** Presentational field list for finance UI (no cross-affiliate fields). */
export function invoiceFinanceFields(invoice: AffiliateInvoiceSummary): Array<{
  label: string;
  value: string;
}> {
  return [
    {
      label: 'Reference',
      value: invoice.invoice_reference ?? invoice.id,
    },
    {
      label: 'Period',
      value: `${invoice.period_start} → ${invoice.period_end}`,
    },
    {
      label: 'Amount',
      value: `${invoice.currency} ${Number(invoice.amount).toFixed(2)}`,
    },
    {
      label: 'Approved amount',
      value:
        invoice.approved_amount == null
          ? '—'
          : `${invoice.currency} ${Number(invoice.approved_amount).toFixed(2)}`,
    },
    { label: 'Upload status', value: invoice.invoice_status },
    {
      label: 'Payment status',
      value: invoice.payment_status ?? '—',
    },
    { label: 'Payment date', value: invoice.payment_date ?? '—' },
    {
      label: 'Payment note',
      value: invoice.notes ?? '—',
    },
  ];
}
