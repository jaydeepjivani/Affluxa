import { describe, expect, it } from 'vitest';
import {
  canAccessInvoiceDocument,
  validateAffiliateInvoiceUpload,
} from './affiliate-invoices';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

describe('affiliate invoices', () => {
  it('blocks cross-affiliate uploads', () => {
    const result = validateAffiliateInvoiceUpload(
      {
        invoice_id: 'inv-1',
        filename: 'invoice.pdf',
        content_type: 'application/pdf',
        byte_size: 1000,
      },
      A,
      B,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe('FORBIDDEN');
  });

  it('allows owner document access and admin override', () => {
    expect(
      canAccessInvoiceDocument({
        actor_affiliate_id: A,
        is_admin: false,
        invoice_affiliate_id: A,
      }),
    ).toBe(true);
    expect(
      canAccessInvoiceDocument({
        actor_affiliate_id: A,
        is_admin: false,
        invoice_affiliate_id: B,
      }),
    ).toBe(false);
    expect(
      canAccessInvoiceDocument({
        actor_affiliate_id: null,
        is_admin: true,
        invoice_affiliate_id: B,
      }),
    ).toBe(true);
  });
});
