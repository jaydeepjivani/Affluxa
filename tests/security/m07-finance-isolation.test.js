'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('M07 finance isolation and security', () => {
  it('keeps invoices.manage admin-only in permissions model', () => {
    const src = read('packages/shared/src/permissions.ts');
    assert.match(src, /'invoices\.manage'/);
    assert.match(src, /admin: \[[\s\S]*'invoices\.manage'/);
    assert.doesNotMatch(
      src,
      /affiliate: \[[\s\S]*'invoices\.manage'/,
    );
  });

  it('affiliate invoice detail route scopes by session affiliate_id', () => {
    const src = read(
      'apps/admin/src/app/api/affiliate/invoices/[id]/route.ts',
    );
    assert.match(src, /requireAffiliatePermission\('affiliate\.invoices\.read'\)/);
    assert.match(src, /financeInvoice\.affiliate_id !== profile\.affiliate_id/);
    assert.match(src, /invoice\.affiliate_id !== profile\.affiliate_id/);
  });

  it('admin invoice APIs require invoices.manage', () => {
    const list = read('apps/admin/src/app/api/invoices/route.ts');
    const detail = read('apps/admin/src/app/api/invoices/[id]/route.ts');
    const payments = read('apps/admin/src/app/api/payments/route.ts');
    assert.match(list, /requirePermission\('invoices\.manage'\)/);
    assert.match(detail, /requirePermission\('invoices\.manage'\)/);
    assert.match(payments, /requirePermission\('invoices\.manage'\)/);
  });

  it('payment history grants writes under admin RLS only (no affiliate insert policy)', () => {
    const sql = read('supabase/migrations/20261117170000_m07_invoice_payment.sql');
    assert.match(
      sql,
      /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.invoice_payment_history/,
    );
    assert.doesNotMatch(sql, /invoice_payment_history_affiliate_insert/);
    assert.match(sql, /invoice_payment_history_admin_all/);
  });

  it('documents private storage path ownership and status-gated upload', () => {
    const finance = read('packages/shared/src/finance.ts');
    assert.match(finance, /buildInvoiceStoragePath/);
    assert.match(finance, /invoices\/\$\{affiliateId\}\/\$\{invoiceId\}/);
    const sql = read('supabase/migrations/20261117170000_m07_invoice_payment.sql');
    assert.match(sql, /guard_invoice_document_storage_path/);
    assert.match(sql, /invoice document affiliate_id must match invoice owner/);
    assert.match(sql, /invoice document upload not allowed for status/);
  });
});
