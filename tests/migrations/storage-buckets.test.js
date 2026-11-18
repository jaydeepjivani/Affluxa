import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const sql = readFileSync(
  new URL('../../supabase/migrations/20261118120000_storage_buckets_and_policies.sql', import.meta.url),
  'utf8',
);

describe('storage buckets migration', () => {
  it('creates private branding and invoices buckets', () => {
    assert.match(sql, /branding-private/);
    assert.match(sql, /invoices-private/);
    assert.match(sql, /public\s*=\s*false|false,/);
  });

  it('defines storage.objects policies for admin and affiliate isolation', () => {
    assert.match(sql, /branding_private_admin_all/);
    assert.match(sql, /invoices_private_affiliate_select/);
    assert.match(sql, /invoices_private_affiliate_insert/);
    assert.match(sql, /current_affiliate_id\(\)/);
    assert.doesNotMatch(sql, /COMMENT ON TABLE storage\.buckets/);
  });
});
