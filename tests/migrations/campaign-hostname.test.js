'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migration = path.join(
  __dirname,
  '../../supabase/migrations/20261205140000_campaign_hostname.sql',
);

describe('campaign hostname migration', () => {
  it('adds a nullable company host constrained to the two brands', () => {
    const sql = fs.readFileSync(migration, 'utf8');
    assert.match(sql, /ADD COLUMN IF NOT EXISTS hostname text/);
    assert.match(sql, /hostname IS NULL/);
    assert.match(sql, /leads\.adafftech\.com/);
    assert.match(sql, /crm\.adtekneka\.com/);
    assert.match(sql, /campaigns_hostname_idx/);
  });
});
