'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('M08 analytics reporting migration', () => {
  const sql = read(
    'supabase/migrations/20261117180000_m08_analytics_reporting_audit.sql',
  );

  it('adds lead and rotator reporting indexes', () => {
    assert.match(sql, /leads_affiliate_occurred_idx/);
    assert.match(sql, /rotator_clicks_business_date_idx/);
    assert.match(sql, /rotator_conversions_business_date_idx/);
  });

  it('indexes postback, WhatsApp, finance and audit explorer paths', () => {
    assert.match(sql, /postback_logs_affiliate_created_idx/);
    assert.match(sql, /notification_queue_delivery_status_idx/);
    assert.match(sql, /affiliate_invoices_status_period_idx/);
    assert.match(sql, /admin_audit_logs_metadata_gin_idx/);
    assert.match(sql, /Retention target 365 days/);
  });
});
