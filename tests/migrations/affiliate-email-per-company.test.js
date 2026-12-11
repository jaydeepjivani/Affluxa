'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migration = path.join(
  path.resolve(__dirname, '../..'),
  'supabase/migrations/20261211120000_affiliate_email_per_company.sql',
);

describe('affiliate email per company', () => {
  it('uniques company email within a company name and ignores deleted rows', () => {
    const sql = fs.readFileSync(migration, 'utf8');
    assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS affiliate_companies_name_email_live_uidx/);
    assert.match(sql, /lower\(trim\(name\)\), lower\(trim\(company_email\)\)/);
    assert.match(sql, /deleted_at IS NULL/);
  });
});
