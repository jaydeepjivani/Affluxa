import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const sql = readFileSync(
  new URL('../../supabase/migrations/20261205120000_host_brands.sql', import.meta.url),
  'utf8',
);

describe('host brands migration', () => {
  it('stores one row per company hostname and keeps drafts off the live snapshot', () => {
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.host_brands/);
    assert.match(sql, /leads\.adafftech\.com/);
    assert.match(sql, /crm\.adtekneka\.com/);
    assert.match(sql, /published jsonb/);
    assert.match(sql, /hostname IN \('leads\.adafftech\.com', 'crm\.adtekneka\.com'\)/);
  });

  it('lets staff read both hosts and limits writes to admins', () => {
    assert.match(sql, /host_brands_select_authenticated/);
    assert.match(sql, /host_brands_admin_insert/);
    assert.match(sql, /host_brands_admin_update/);
    assert.match(sql, /public\.is_admin\(\)/);
    assert.match(sql, /REVOKE ALL ON TABLE public\.host_brands FROM anon/);
    assert.doesNotMatch(sql, /FOR DELETE/);
  });
});
