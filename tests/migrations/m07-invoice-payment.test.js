'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('M07 invoice payment migration', () => {
  const sql = read('supabase/migrations/20261117170000_m07_invoice_payment.sql');

  it('adds unique invoice references and period timezone', () => {
    assert.match(sql, /invoice_reference/);
    assert.match(sql, /affiliate_invoices_reference_uidx/);
    assert.match(sql, /timezone text NOT NULL DEFAULT 'UTC'/);
    assert.match(sql, /settlement_month_bounds/);
  });

  it('creates payout snapshots and payment history with affiliate isolation', () => {
    assert.match(sql, /invoice_payout_snapshots/);
    assert.match(sql, /invoice_payment_history/);
    assert.match(sql, /invoice_payout_snapshots_affiliate_select/);
    assert.match(sql, /invoice_payment_history_affiliate_select/);
    assert.match(sql, /affiliate_id = public\.current_affiliate_id\(\)/);
    assert.match(
      sql,
      /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.invoice_payout_snapshots/,
    );
    assert.match(
      sql,
      /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.invoice_payment_history/,
    );
  });

  it('exposes service-role ledger sum and guards document storage paths', () => {
    assert.match(sql, /sum_affiliate_payout_for_period/);
    assert.match(sql, /GRANT EXECUTE[\s\S]*TO service_role/);
    assert.match(sql, /guard_invoice_document_storage_path/);
    assert.match(sql, /invoices\/\{affiliate_id\}\/\{invoice_id\}\/\{filename\}/);
    assert.match(sql, /application\/pdf/);
  });

  it('restores admin UPDATE carefully without affiliate UPDATE policy', () => {
    assert.match(sql, /GRANT UPDATE ON TABLE public\.affiliate_invoices TO authenticated/);
    assert.match(sql, /No affiliate UPDATE policy/);
    assert.doesNotMatch(
      sql,
      /CREATE POLICY affiliate_invoices_affiliate_update/,
    );
  });
});
