'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migration = path.join(
  path.resolve(__dirname, '../..'),
  'supabase/migrations/20261211120000_affiliate_email_per_company.sql',
);

const hostnameMigration = path.join(
  path.resolve(__dirname, '../..'),
  'supabase/migrations/20261211123000_affiliate_company_hostname.sql',
);

describe('affiliate email per company', () => {
  it('uniques company email within a company name and ignores deleted rows', () => {
    const sql = fs.readFileSync(migration, 'utf8');
    assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS affiliate_companies_name_email_live_uidx/);
    assert.match(sql, /lower\(trim\(name\)\), lower\(trim\(company_email\)\)/);
    assert.match(sql, /deleted_at IS NULL/);
  });

  it('moves uniqueness onto the company site', () => {
    const sql = fs.readFileSync(hostnameMigration, 'utf8');
    assert.match(sql, /ADD COLUMN IF NOT EXISTS hostname text/);
    assert.match(sql, /REFERENCES public\.host_brands \(hostname\)/);
    assert.match(sql, /DROP INDEX IF EXISTS public\.affiliate_companies_name_email_live_uidx/);
    assert.match(sql, /affiliate_companies_host_email_live_uidx/);
    assert.match(sql, /hostname, lower\(trim\(company_email\)\)/);
  });
});
