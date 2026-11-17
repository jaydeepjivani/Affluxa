'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const migration = path.join(
  root,
  'supabase/migrations/20261117095000_m02_affiliate_campaigns.sql',
);

describe('M02.4 affiliate-campaign assignment migration', () => {
  it('creates assignment table with affiliate active-select and campaign assigned-select', () => {
    assert.ok(fs.existsSync(migration));
    const sql = fs.readFileSync(migration, 'utf8');
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.affiliate_campaigns/);
    assert.match(sql, /affiliate_campaigns_unique_pair/);
    assert.match(sql, /affiliate_campaigns_affiliate_select_active/);
    assert.match(sql, /campaigns_affiliate_select_assigned/);
    assert.match(sql, /status = 'active'/);
  });
});
