'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('M05 affiliate portal migration', () => {
  const sql = read('supabase/migrations/20261117150000_m05_affiliate_portal.sql');

  it('adds affiliate own-row RLS for tracking links and postbacks', () => {
    assert.match(sql, /tracking_link_generations_affiliate_select/);
    assert.match(sql, /tracking_link_generations_affiliate_insert/);
    assert.match(sql, /postback_configs_affiliate_select/);
    assert.match(sql, /postback_configs_affiliate_insert/);
    assert.match(sql, /postback_configs_affiliate_update/);
    assert.match(sql, /postback_logs_affiliate_select/);
    assert.match(sql, /affiliate_id = public\.current_affiliate_id\(\)/);
  });

  it('exposes aggregate-only dashboard RPC without returning fields', () => {
    assert.match(sql, /affiliate_dashboard_aggregates/);
    assert.match(sql, /SECURITY DEFINER/);
    assert.doesNotMatch(sql, /jsonb_build_object\([\s\S]*'fields'/);
    assert.match(sql, /sell_rate/);
  });

  it('creates notification and invoice stubs with owner isolation', () => {
    assert.match(sql, /affiliate_notification_settings/);
    assert.match(sql, /admin_suspended/);
    assert.match(sql, /preserve_notification_admin_suspended/);
    assert.match(sql, /affiliate_invoices/);
    assert.match(sql, /affiliate_invoice_documents/);
    assert.match(sql, /affiliate_invoices_affiliate_select/);
    assert.match(sql, /affiliate_invoice_documents_affiliate_insert/);
  });

  it('allows assigned rotator metadata select without destination config grants', () => {
    assert.match(sql, /rotators_affiliate_assigned_select/);
    assert.match(sql, /rotator_campaigns_affiliate_select/);
    assert.doesNotMatch(sql, /rotator_destinations_affiliate/);
  });
});
