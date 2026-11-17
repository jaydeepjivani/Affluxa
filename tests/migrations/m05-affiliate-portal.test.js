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

  it('initially documents assigned rotator access (hardened in follow-up migration)', () => {
    assert.match(sql, /rotators_affiliate_assigned_select/);
    assert.match(sql, /rotator_campaigns_affiliate_select/);
    assert.doesNotMatch(sql, /rotator_destinations_affiliate/);
  });
});

describe('M05 affiliate portal hardening migration', () => {
  const sql = read(
    'supabase/migrations/20261117150100_m05_affiliate_portal_hardening.sql',
  );

  it('revokes secret_encrypted SELECT from authenticated', () => {
    assert.match(sql, /REVOKE ALL ON TABLE public\.postback_configs FROM authenticated/);
    const selectGrant = sql.match(
      /GRANT SELECT \(([^)]*)\) ON TABLE public\.postback_configs TO authenticated/,
    );
    assert.ok(selectGrant, 'expected column-level SELECT grant');
    assert.doesNotMatch(selectGrant[1], /secret_encrypted/);
    assert.match(selectGrant[1], /url_template/);
  });

  it('forces unverified notification inserts for affiliates', () => {
    assert.match(sql, /guard_affiliate_notification_insert/);
    assert.match(sql, /verification_status = 'unverified'/);
    assert.match(sql, /NEW\.verification_status := 'unverified'/);
  });

  it('replaces rotator table SELECT with safe metadata RPC', () => {
    assert.match(sql, /DROP POLICY IF EXISTS rotators_affiliate_assigned_select/);
    assert.match(sql, /list_affiliate_rotator_links/);
    assert.doesNotMatch(sql, /SELECT[\s\S]*r\.notes/);
  });
});
