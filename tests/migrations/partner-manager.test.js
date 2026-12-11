'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sql = fs.readFileSync(
  path.join(__dirname, '../../supabase/migrations/20261205120100_partner_manager.sql'),
  'utf8',
);

describe('partner manager migration', () => {
  it('stores one employee manager and scopes partner tables to that employee', () => {
    assert.match(sql, /ADD COLUMN IF NOT EXISTS manager_id uuid REFERENCES public\.profiles/);
    assert.match(sql, /CREATE OR REPLACE FUNCTION public\.staff_sees_affiliate/);
    assert.match(sql, /CREATE OR REPLACE FUNCTION public\.current_user_is_privileged/);
    assert.match(sql, /manager must be an employee/);
    assert.match(sql, /affiliate_companies_select_own_or_admin/);
    assert.match(sql, /id = public\.current_affiliate_id\(\)/);
    for (const table of [
      'affiliate_admin_notes',
      'affiliate_campaigns',
      'tracking_link_generations',
      'postback_configs',
      'postback_logs',
      'leads',
      'affiliate_invoices',
      'notification_logs',
      'notification_queue',
      'rotator_clicks',
    ]) {
      assert.match(sql, new RegExp(`ON public\\.${table}`));
    }
    assert.match(sql, /staff_sees_affiliate\(affiliate_id\)/);
    assert.doesNotMatch(sql, /role = 'affiliate'::public\.app_role[\s\S]{0,80}manager_id/);
  });
});
