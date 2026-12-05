import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const sql = readFileSync(
  new URL('../../supabase/migrations/20261205183000_host_assets.sql', import.meta.url),
  'utf8',
);

describe('host assets migration', () => {
  it('keys each logo by hostname and asset type', () => {
    assert.match(sql, /ADD COLUMN IF NOT EXISTS hostname text/);
    assert.match(sql, /leads\.adafftech\.com/);
    assert.match(sql, /crm\.adtekneka\.com/);
    assert.match(sql, /system_assets_host_asset_uidx/);
    assert.match(sql, /ON public\.system_assets \(hostname, asset_key\)/);
    assert.match(sql, /DROP INDEX IF EXISTS public\.system_assets_asset_key_uidx/);
  });

  it('copies a shared file onto both hosts before dropping the unscoped row', () => {
    assert.match(sql, /WHERE asset\.hostname IS NULL/);
    assert.match(sql, /DELETE FROM public\.system_assets WHERE hostname IS NULL/);
  });
});
