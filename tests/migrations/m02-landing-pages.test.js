'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const migration = path.join(
  root,
  'supabase/migrations/20261117094000_m02_landing_pages.sql',
);

describe('M02.3 landing pages migration', () => {
  it('creates landing_pages with campaign FK and admin-only RLS', () => {
    assert.ok(fs.existsSync(migration));
    const sql = fs.readFileSync(migration, 'utf8');
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.landing_pages/);
    assert.match(sql, /REFERENCES public\.campaigns/);
    assert.match(sql, /destination_url/);
    assert.match(sql, /FORCE ROW LEVEL SECURITY/);
    assert.match(sql, /landing_pages_admin_all/);
    assert.match(sql, /USING \(public\.is_admin\(\)\)/);
  });
});
