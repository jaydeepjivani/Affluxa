import type { AffiliateApiClient } from '../api/client';

export type InvoicesScreenModel = {
  title: 'Invoices';
  description: string;
  invoices: unknown[];
  error: string | null;
};

export const invoicesCopy = {
  title: 'Invoices',
  description:
    'Your invoice periods, amounts, upload status and payment notes. Documents are private to you and admins.',
} as const;

export async function loadInvoicesScreen(
  api: AffiliateApiClient,
): Promise<InvoicesScreenModel> {
  const result = await api.getInvoices();
  if (!result.ok) {
    return {
      title: 'Invoices',
      description: invoicesCopy.description,
      invoices: [],
      error: result.error,
    };
  }
  return {
    title: 'Invoices',
    description: invoicesCopy.description,
    invoices: Array.isArray(result.data) ? result.data : [],
    error: null,
  };
}
