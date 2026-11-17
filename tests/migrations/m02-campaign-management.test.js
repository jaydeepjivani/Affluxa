'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const migration = path.join(
  root,
  'supabase/migrations/20261117093000_m02_campaign_management.sql',
);

describe('M02.2 campaign management migration', () => {
  it('creates campaigns with caps, currency and admin-only RLS', () => {
    assert.ok(fs.existsSync(migration));
    const sql = fs.readFileSync(migration, 'utf8');
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.campaigns/);
    assert.match(sql, /payout_currency/);
    assert.match(sql, /daily_cap/);
    assert.match(sql, /allowed_regions/);
    assert.match(sql, /FORCE ROW LEVEL SECURITY/);
    assert.match(sql, /campaigns_admin_all/);
    assert.match(sql, /USING \(public\.is_admin\(\)\)/);
    assert.doesNotMatch(sql, /current_affiliate_id/);
  });
});
